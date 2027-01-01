import { eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, fixedExpenses, settings } from "../db/index.js";
import { loadFixedCostConfig, loadSettings } from "../lib/costs.js";

export const costConfigRouter = Router();

/** Despesas fixas, horas produtivas e margem padrão, mais o custo fixo por hora já calculado. */
costConfigRouter.get("/cost-config", async (_req, res) => {
  const [expenses, cfg] = await Promise.all([
    db.select().from(fixedExpenses).orderBy(fixedExpenses.id),
    loadFixedCostConfig(),
  ]);
  res.json({ expenses, ...cfg });
});

costConfigRouter.put("/cost-config", async (req, res) => {
  const body = z
    .object({
      productiveHoursPerMonth: z.number().positive(),
      defaultMarginPct: z.number().min(0),
    })
    .parse(req.body);
  await loadSettings();
  await db.update(settings).set(body).where(eq(settings.id, 1));
  res.json(await loadFixedCostConfig());
});

const expenseBody = z.object({ name: z.string().min(1), amount: z.number().min(0) });

costConfigRouter.post("/fixed-expenses", async (req, res) => {
  const [row] = await db.insert(fixedExpenses).values(expenseBody.parse(req.body)).returning();
  res.status(201).json(row);
});
costConfigRouter.put("/fixed-expenses/:id", async (req, res) => {
  const [row] = await db
    .update(fixedExpenses)
    .set(expenseBody.parse(req.body))
    .where(eq(fixedExpenses.id, Number(req.params["id"])))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Despesa não encontrada." });
    return;
  }
  res.json(row);
});
costConfigRouter.delete("/fixed-expenses/:id", async (req, res) => {
  await db.delete(fixedExpenses).where(eq(fixedExpenses.id, Number(req.params["id"])));
  res.status(204).end();
});
