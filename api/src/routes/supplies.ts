import { desc, eq, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, stockMovements, supplies } from "../db/index.js";

export const suppliesRouter = Router();

const supplyBody = z.object({
  name: z.string().min(1),
  category: z.string().min(1).default("Geral"),
  unit: z.string().min(1).default("un"),
  minQty: z.number().min(0).default(0),
  unitCost: z.number().min(0).default(0),
  supplier: z.string().nullish(),
  /** Estoque inicial, usado só na criação. */
  initialQty: z.number().min(0).optional(),
});

suppliesRouter.get("/supplies", async (_req, res) => {
  res.json(await db.select().from(supplies).orderBy(supplies.name));
});

suppliesRouter.post("/supplies", async (req, res) => {
  const { initialQty, ...body } = supplyBody.parse(req.body);
  const [row] = await db
    .insert(supplies)
    .values({ ...body, stockQty: initialQty ?? 0 })
    .returning();
  if (initialQty) {
    await db.insert(stockMovements).values({ supplyId: row.id, quantity: initialQty, reason: "Estoque inicial" });
  }
  res.status(201).json(row);
});

suppliesRouter.put("/supplies/:id", async (req, res) => {
  const { initialQty: _ignored, ...body } = supplyBody.parse(req.body);
  const [row] = await db.update(supplies).set(body).where(eq(supplies.id, Number(req.params["id"]))).returning();
  if (!row) {
    res.status(404).json({ error: "Insumo não encontrado." });
    return;
  }
  res.json(row);
});

suppliesRouter.delete("/supplies/:id", async (req, res) => {
  try {
    await db.delete(supplies).where(eq(supplies.id, Number(req.params["id"])));
    res.status(204).end();
  } catch {
    res.status(409).json({ error: "Insumo em uso em uma ficha técnica. Remova da ficha antes de excluir." });
  }
});

/** Entrada (compra) ou ajuste. Quantidade positiva soma, negativa subtrai. */
suppliesRouter.post("/supplies/:id/movements", async (req, res) => {
  const body = z
    .object({
      quantity: z.number().refine((n) => n !== 0, "Quantidade não pode ser zero."),
      reason: z.string().min(1).default("Entrada"),
      /** Se informado em uma entrada, atualiza o custo unitário. */
      unitCost: z.number().min(0).optional(),
    })
    .parse(req.body);
  const id = Number(req.params["id"]);
  const [row] = await db
    .update(supplies)
    .set({
      stockQty: sql`${supplies.stockQty} + ${body.quantity}`,
      ...(body.unitCost !== undefined && body.quantity > 0 ? { unitCost: body.unitCost } : {}),
    })
    .where(eq(supplies.id, id))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Insumo não encontrado." });
    return;
  }
  await db.insert(stockMovements).values({ supplyId: id, quantity: body.quantity, reason: body.reason });
  res.status(201).json(row);
});

suppliesRouter.get("/supplies/:id/movements", async (req, res) => {
  res.json(
    await db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.supplyId, Number(req.params["id"])))
      .orderBy(desc(stockMovements.createdAt))
      .limit(100),
  );
});
