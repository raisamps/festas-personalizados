import { eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, productSupplies, products, supplies } from "../db/index.js";
import { computeProductCosts } from "../lib/costs.js";

export const productsRouter = Router();

const productBody = z.object({
  name: z.string().min(1),
  description: z.string().nullish(),
  occasionId: z.number().int().nullish(),
  machineId: z.number().int().nullish(),
  price: z.number().min(0).default(0),
  laborMinutes: z.number().int().min(0).default(0),
  laborHourlyRate: z.number().min(0).default(0),
  /** Margem sobre o custo (%). Vazio = usa a margem padrão. */
  marginPct: z.number().min(0).nullish(),
  incompleteRecipe: z.boolean().default(false),
  photoUrl: z.string().nullish(),
  active: z.boolean().default(true),
  /** Ficha técnica: insumo e quantidade por unidade. */
  recipe: z
    .array(z.object({ supplyId: z.number().int(), quantity: z.number().positive() }))
    .default([]),
});

async function loadRecipe(productId: number) {
  return db
    .select({
      id: productSupplies.id,
      supplyId: productSupplies.supplyId,
      quantity: productSupplies.quantity,
      name: supplies.name,
      unit: supplies.unit,
      unitCost: supplies.unitCost,
    })
    .from(productSupplies)
    .innerJoin(supplies, eq(supplies.id, productSupplies.supplyId))
    .where(eq(productSupplies.productId, productId));
}

productsRouter.get("/products", async (_req, res) => {
  const rows = await db.select().from(products).orderBy(products.name);
  const costs = await computeProductCosts();
  res.json(rows.map((p) => ({ ...p, cost: costs.get(p.id) ?? null })));
});

productsRouter.get("/products/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  const [product] = await db.select().from(products).where(eq(products.id, id));
  if (!product) {
    res.status(404).json({ error: "Produto não encontrado." });
    return;
  }
  const costs = await computeProductCosts([id]);
  res.json({ ...product, recipe: await loadRecipe(id), cost: costs.get(id) ?? null });
});

productsRouter.post("/products", async (req, res) => {
  const { recipe, ...body } = productBody.parse(req.body);
  const id = await db.transaction(async (tx) => {
    const [row] = await tx.insert(products).values(body).returning();
    if (recipe.length) {
      await tx.insert(productSupplies).values(recipe.map((r) => ({ ...r, productId: row.id })));
    }
    return row.id;
  });
  res.status(201).json({ id });
});

productsRouter.put("/products/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  const { recipe, ...body } = productBody.parse(req.body);
  const found = await db.transaction(async (tx) => {
    const [row] = await tx.update(products).set(body).where(eq(products.id, id)).returning();
    if (!row) return false;
    await tx.delete(productSupplies).where(eq(productSupplies.productId, id));
    if (recipe.length) {
      await tx.insert(productSupplies).values(recipe.map((r) => ({ ...r, productId: id })));
    }
    return true;
  });
  if (!found) {
    res.status(404).json({ error: "Produto não encontrado." });
    return;
  }
  res.json({ id });
});

/** Cria uma cópia do produto com a mesma ficha, para ajustar sem mexer no original. */
productsRouter.post("/products/:id/duplicate", async (req, res) => {
  const id = Number(req.params["id"]);
  const [orig] = await db.select().from(products).where(eq(products.id, id));
  if (!orig) {
    res.status(404).json({ error: "Produto não encontrado." });
    return;
  }
  const recipe = await db.select().from(productSupplies).where(eq(productSupplies.productId, id));
  const { id: _id, createdAt: _createdAt, name, ...rest } = orig;
  const newId = await db.transaction(async (tx) => {
    // Cópia nasce inativa: não aparece na vitrine até você revisar e ativar.
    const [row] = await tx
      .insert(products)
      .values({ ...rest, name: `${name} (cópia)`, active: false })
      .returning();
    if (recipe.length) {
      await tx
        .insert(productSupplies)
        .values(recipe.map((r) => ({ productId: row.id, supplyId: r.supplyId, quantity: r.quantity })));
    }
    return row.id;
  });
  res.status(201).json({ id: newId });
});

productsRouter.delete("/products/:id", async (req, res) => {
  await db.delete(products).where(eq(products.id, Number(req.params["id"])));
  res.status(204).end();
});
