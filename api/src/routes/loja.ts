import { eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { customers, db, orderItems, orders, occasions, products } from "../db/index.js";

/** Rotas públicas da vitrine: sem login e sem preço/custo. */
export const lojaRouter = Router();

lojaRouter.get("/loja/config", (_req, res) => {
  res.json({
    businessName: process.env["BUSINESS_NAME"] ?? "MS Bespoke",
    whatsapp: (process.env["WHATSAPP_NUMBER"] ?? "").replace(/\D/g, ""),
    instagram: process.env["INSTAGRAM_USER"] ?? "",
  });
});

lojaRouter.get("/loja/catalogo", async (_req, res) => {
  const occ = await db.select().from(occasions).orderBy(occasions.name);
  const prods = await db
    .select({
      id: products.id,
      name: products.name,
      description: products.description,
      occasionId: products.occasionId,
      photoUrl: products.photoUrl,
    })
    .from(products)
    .where(eq(products.active, true))
    .orderBy(products.name);
  res.json({ occasions: occ, products: prods });
});

// Limite simples por IP para o formulário não virar spam (5 pedidos por hora).
const hits = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= 5) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

const quoteBody = z.object({
  name: z.string().trim().min(1, "Informe seu nome.").max(120),
  phone: z.string().trim().min(8, "Informe um WhatsApp com DDD.").max(30),
  email: z.string().trim().email("E-mail inválido.").max(160).or(z.literal("")).optional(),
  occasionId: z.number().int().nullish(),
  eventDate: z.string().date().nullish(),
  quantity: z.number().int().min(1).max(100000).nullish(),
  message: z.string().trim().max(2000).optional(),
  productIds: z.array(z.number().int()).max(30).default([]),
});

lojaRouter.post("/loja/orcamento", async (req, res) => {
  const clientIp = String(req.headers["x-nf-client-connection-ip"] ?? req.ip ?? "?");
  if (tooMany(clientIp)) {
    res.status(429).json({ error: "Muitas solicitações. Tente novamente mais tarde." });
    return;
  }
  const b = quoteBody.parse(req.body);

  const chosen = b.productIds.length
    ? (await db.select().from(products).where(eq(products.active, true))).filter((p) => b.productIds.includes(p.id))
    : [];
  const occ = b.occasionId
    ? (await db.select().from(occasions).where(eq(occasions.id, b.occasionId)))[0]
    : undefined;

  const notes = [
    "[Vitrine] Pedido de orçamento recebido pelo site.",
    occ ? `Ocasião: ${occ.name}` : null,
    b.quantity ? `Quantidade aproximada: ${b.quantity}` : null,
    b.message ? `Mensagem: ${b.message}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const id = await db.transaction(async (tx) => {
    const [customer] = await tx
      .insert(customers)
      .values({ name: b.name, phone: b.phone, email: b.email || null, notes: "Contato via vitrine" })
      .returning();
    const [order] = await tx
      .insert(orders)
      .values({
        customerId: customer.id,
        occasionId: occ?.id ?? null,
        eventDate: b.eventDate ?? null,
        notes,
        status: "orcamento",
      })
      .returning();
    const items = chosen.length
      ? chosen.map((p) => ({ orderId: order.id, productId: p.id, description: p.name, quantity: b.quantity ?? 1, unitPrice: 0 }))
      : [{ orderId: order.id, productId: null, description: "A definir (pedido pela vitrine)", quantity: b.quantity ?? 1, unitPrice: 0 }];
    await tx.insert(orderItems).values(items);
    return order.id;
  });

  res.status(201).json({ ok: true, protocolo: id });
});
