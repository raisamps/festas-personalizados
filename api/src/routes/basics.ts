import { eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { customers, db, LINES, machines, occasions } from "../db/index.js";

export const basicsRouter = Router();

// ---- Máquinas ----
const machineBody = z.object({
  name: z.string().min(1),
  type: z.string().min(1).default("Outra"),
  notes: z.string().nullish(),
  hourlyCost: z.number().min(0).default(0),
  purchasePrice: z.number().min(0).nullish(),
  lifeYears: z.number().positive().nullish(),
  hoursPerMonth: z.number().positive().nullish(),
  powerWatts: z.number().int().min(0).nullish(),
  maintenancePct: z.number().min(0).nullish(),
  energyTariff: z.number().min(0).nullish(),
});

basicsRouter.get("/machines", async (_req, res) => {
  res.json(await db.select().from(machines).orderBy(machines.name));
});
basicsRouter.post("/machines", async (req, res) => {
  const [row] = await db.insert(machines).values(machineBody.parse(req.body)).returning();
  res.status(201).json(row);
});
basicsRouter.put("/machines/:id", async (req, res) => {
  const [row] = await db
    .update(machines)
    .set(machineBody.parse(req.body))
    .where(eq(machines.id, Number(req.params["id"])))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Máquina não encontrada." });
    return;
  }
  res.json(row);
});
basicsRouter.delete("/machines/:id", async (req, res) => {
  await db.delete(machines).where(eq(machines.id, Number(req.params["id"])));
  res.status(204).end();
});

// ---- Ocasiões ----
const occasionBody = z.object({ name: z.string().min(1), line: z.enum(LINES).default("festas") });

basicsRouter.get("/occasions", async (_req, res) => {
  res.json(await db.select().from(occasions).orderBy(occasions.name));
});
basicsRouter.post("/occasions", async (req, res) => {
  const [row] = await db
    .insert(occasions)
    .values(occasionBody.parse(req.body))
    .onConflictDoNothing()
    .returning();
  if (!row) {
    res.status(409).json({ error: "Ocasião já existe." });
    return;
  }
  res.status(201).json(row);
});
basicsRouter.patch("/occasions/:id/line", async (req, res) => {
  const { line } = z.object({ line: z.enum(LINES) }).parse(req.body);
  const [row] = await db
    .update(occasions)
    .set({ line })
    .where(eq(occasions.id, Number(req.params["id"])))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Ocasião não encontrada." });
    return;
  }
  res.json(row);
});
basicsRouter.delete("/occasions/:id", async (req, res) => {
  await db.delete(occasions).where(eq(occasions.id, Number(req.params["id"])));
  res.status(204).end();
});

// ---- Clientes ----
const customerBody = z.object({
  name: z.string().min(1),
  phone: z.string().nullish(),
  email: z.string().nullish(),
  notes: z.string().nullish(),
});

basicsRouter.get("/customers", async (_req, res) => {
  res.json(await db.select().from(customers).orderBy(customers.name));
});
basicsRouter.post("/customers", async (req, res) => {
  const [row] = await db.insert(customers).values(customerBody.parse(req.body)).returning();
  res.status(201).json(row);
});
basicsRouter.put("/customers/:id", async (req, res) => {
  const [row] = await db
    .update(customers)
    .set(customerBody.parse(req.body))
    .where(eq(customers.id, Number(req.params["id"])))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Cliente não encontrado." });
    return;
  }
  res.json(row);
});
basicsRouter.delete("/customers/:id", async (req, res) => {
  try {
    await db.delete(customers).where(eq(customers.id, Number(req.params["id"])));
    res.status(204).end();
  } catch {
    res.status(409).json({ error: "Cliente possui pedidos e não pode ser excluído." });
  }
});
