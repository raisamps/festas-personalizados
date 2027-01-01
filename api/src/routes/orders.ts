import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import {
  ORDER_STATUSES,
  customers,
  db,
  occasions,
  orderItems,
  orders,
  productSupplies,
  stockMovements,
  supplies,
  transactions,
} from "../db/index.js";
import { computeProductCosts } from "../lib/costs.js";

export const ordersRouter = Router();

const itemSchema = z.object({
  productId: z.number().int().nullish(),
  description: z.string().min(1),
  quantity: z.number().int().min(1).default(1),
  unitPrice: z.number().min(0).default(0),
});

const orderBody = z.object({
  customerId: z.number().int(),
  occasionId: z.number().int().nullish(),
  eventDate: z.string().date().nullish(),
  dueDate: z.string().date().nullish(),
  discount: z.number().min(0).default(0),
  notes: z.string().nullish(),
  items: z.array(itemSchema).min(1, "Inclua ao menos um item."),
});

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function itemsWithCost(items: z.infer<typeof itemSchema>[]) {
  const ids = [...new Set(items.map((i) => i.productId).filter((v): v is number => !!v))];
  const costs = await computeProductCosts(ids);
  return items.map((i) => ({
    productId: i.productId ?? null,
    description: i.description,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    unitCost: i.productId ? (costs.get(i.productId)?.total ?? 0) : 0,
  }));
}

/** Soma o que cada insumo precisa para os itens do pedido. */
async function supplyNeeds(tx: Tx, orderId: number) {
  const rows = await tx
    .select({
      supplyId: productSupplies.supplyId,
      need: sql<number>`sum(${productSupplies.quantity} * ${orderItems.quantity})`.mapWith(Number),
    })
    .from(orderItems)
    .innerJoin(productSupplies, eq(productSupplies.productId, orderItems.productId))
    .where(eq(orderItems.orderId, orderId))
    .groupBy(productSupplies.supplyId);
  return rows;
}

async function deductStock(tx: Tx, orderId: number) {
  const shortages: { supplyId: number; name: string; missing: number }[] = [];
  for (const { supplyId, need } of await supplyNeeds(tx, orderId)) {
    const [row] = await tx
      .update(supplies)
      .set({ stockQty: sql`${supplies.stockQty} - ${need}` })
      .where(eq(supplies.id, supplyId))
      .returning();
    await tx
      .insert(stockMovements)
      .values({ supplyId, quantity: -need, reason: `Pedido #${orderId}`, orderId });
    if (row && row.stockQty < 0) shortages.push({ supplyId, name: row.name, missing: -row.stockQty });
  }
  await tx.update(orders).set({ stockDeducted: true }).where(eq(orders.id, orderId));
  return shortages;
}

async function restoreStock(tx: Tx, orderId: number) {
  for (const { supplyId, need } of await supplyNeeds(tx, orderId)) {
    await tx
      .update(supplies)
      .set({ stockQty: sql`${supplies.stockQty} + ${need}` })
      .where(eq(supplies.id, supplyId));
    await tx
      .insert(stockMovements)
      .values({ supplyId, quantity: need, reason: `Estorno do pedido #${orderId}`, orderId });
  }
  await tx.update(orders).set({ stockDeducted: false }).where(eq(orders.id, orderId));
}

async function summaries(orderIds: number[]) {
  if (!orderIds.length) return new Map<number, { total: number; cost: number; paid: number }>();
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds));
  const paid = await db
    .select({ orderId: transactions.orderId, paid: sql<number>`sum(${transactions.amount})`.mapWith(Number) })
    .from(transactions)
    .where(and(inArray(transactions.orderId, orderIds), eq(transactions.type, "receita")))
    .groupBy(transactions.orderId);
  const map = new Map<number, { total: number; cost: number; paid: number }>();
  for (const id of orderIds) map.set(id, { total: 0, cost: 0, paid: 0 });
  for (const it of items) {
    const s = map.get(it.orderId)!;
    s.total += it.quantity * it.unitPrice;
    s.cost += it.quantity * it.unitCost;
  }
  for (const p of paid) if (p.orderId) map.get(p.orderId)!.paid = p.paid;
  return map;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

ordersRouter.get("/orders", async (req, res) => {
  const status = typeof req.query["status"] === "string" ? req.query["status"] : undefined;
  const rows = await db
    .select({
      id: orders.id,
      status: orders.status,
      eventDate: orders.eventDate,
      dueDate: orders.dueDate,
      discount: orders.discount,
      customerId: orders.customerId,
      customerName: customers.name,
      occasionId: orders.occasionId,
      occasionName: occasions.name,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .leftJoin(occasions, eq(occasions.id, orders.occasionId))
    .where(status ? eq(orders.status, status as (typeof ORDER_STATUSES)[number]) : undefined)
    .orderBy(desc(orders.createdAt));
  const sums = await summaries(rows.map((r) => r.id));
  res.json(
    rows.map((r) => {
      const s = sums.get(r.id)!;
      const total = round2(s.total - r.discount);
      return { ...r, total, paid: round2(s.paid), balance: round2(total - s.paid) };
    }),
  );
});

ordersRouter.get("/orders/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order) {
    res.status(404).json({ error: "Pedido não encontrado." });
    return;
  }
  const [customer] = await db.select().from(customers).where(eq(customers.id, order.customerId));
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
  const payments = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.orderId, id), eq(transactions.type, "receita")))
    .orderBy(transactions.date);
  const s = (await summaries([id])).get(id)!;
  const total = round2(s.total - order.discount);
  res.json({
    ...order,
    customer,
    items,
    payments,
    total,
    cost: round2(s.cost),
    paid: round2(s.paid),
    balance: round2(total - s.paid),
    margin: round2(total - s.cost),
  });
});

ordersRouter.post("/orders", async (req, res) => {
  const { items, ...body } = orderBody.parse(req.body);
  const withCost = await itemsWithCost(items);
  const id = await db.transaction(async (tx) => {
    const [row] = await tx.insert(orders).values(body).returning();
    await tx.insert(orderItems).values(withCost.map((i) => ({ ...i, orderId: row.id })));
    return row.id;
  });
  res.status(201).json({ id });
});

ordersRouter.put("/orders/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  const { items, ...body } = orderBody.parse(req.body);
  const [current] = await db.select().from(orders).where(eq(orders.id, id));
  if (!current) {
    res.status(404).json({ error: "Pedido não encontrado." });
    return;
  }
  if (current.stockDeducted) {
    res.status(409).json({ error: "O estoque deste pedido já foi baixado. Volte o status para Orçamento ou Aprovado para editar os itens." });
    return;
  }
  const withCost = await itemsWithCost(items);
  await db.transaction(async (tx) => {
    await tx.update(orders).set(body).where(eq(orders.id, id));
    await tx.delete(orderItems).where(eq(orderItems.orderId, id));
    await tx.insert(orderItems).values(withCost.map((i) => ({ ...i, orderId: id })));
  });
  res.json({ id });
});

/**
 * Muda o status. Ao entrar em Produção (ou depois) baixa o estoque pela ficha técnica;
 * ao voltar para Orçamento/Aprovado ou cancelar, estorna.
 */
ordersRouter.patch("/orders/:id/status", async (req, res) => {
  const id = Number(req.params["id"]);
  const { status } = z.object({ status: z.enum(ORDER_STATUSES) }).parse(req.body);
  const [current] = await db.select().from(orders).where(eq(orders.id, id));
  if (!current) {
    res.status(404).json({ error: "Pedido não encontrado." });
    return;
  }
  const consumes = status === "producao" || status === "pronto" || status === "entregue";
  const shortages = await db.transaction(async (tx) => {
    let result: { supplyId: number; name: string; missing: number }[] = [];
    if (consumes && !current.stockDeducted) result = await deductStock(tx, id);
    if (!consumes && current.stockDeducted) await restoreStock(tx, id);
    await tx.update(orders).set({ status }).where(eq(orders.id, id));
    return result;
  });
  res.json({ id, status, shortages });
});

ordersRouter.delete("/orders/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  const [current] = await db.select().from(orders).where(eq(orders.id, id));
  if (!current) {
    res.status(204).end();
    return;
  }
  await db.transaction(async (tx) => {
    if (current.stockDeducted) await restoreStock(tx, id);
    await tx.delete(orders).where(eq(orders.id, id));
  });
  res.status(204).end();
});

/** Registra sinal ou pagamento: vira receita no financeiro, ligada ao pedido. */
ordersRouter.post("/orders/:id/payments", async (req, res) => {
  const id = Number(req.params["id"]);
  const body = z
    .object({
      amount: z.number().positive(),
      date: z.string().date(),
      description: z.string().min(1).default("Pagamento"),
    })
    .parse(req.body);
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order) {
    res.status(404).json({ error: "Pedido não encontrado." });
    return;
  }
  const [row] = await db
    .insert(transactions)
    .values({ type: "receita", category: "Pedidos", orderId: id, ...body })
    .returning();
  res.status(201).json(row);
});
