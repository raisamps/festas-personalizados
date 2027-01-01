import { eq, inArray } from "drizzle-orm";
import { db, fixedExpenses, machines, productSupplies, products, settings, supplies } from "../db/index.js";

export interface ProductCost {
  suppliesCost: number;
  machineCost: number;
  laborCost: number;
  /** Parcela das despesas fixas (aluguel, luz...) rateada pelas horas do produto. */
  fixedCost: number;
  total: number;
  /** Margem aplicada (%): a do produto ou a padrão. */
  marginPct: number;
  /** Custo total × (1 + margem). */
  suggestedPrice: number;
}

export interface FixedCostConfig {
  monthlyTotal: number;
  productiveHours: number;
  /** Custo fixo por hora produtiva. */
  perHour: number;
  defaultMarginPct: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function loadSettings() {
  await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  return row;
}

export async function loadFixedCostConfig(): Promise<FixedCostConfig> {
  const [cfg, expenses] = await Promise.all([loadSettings(), db.select().from(fixedExpenses)]);
  const monthlyTotal = expenses.reduce((sum, e) => sum + e.amount, 0);
  const productiveHours = cfg.productiveHoursPerMonth;
  return {
    monthlyTotal: round2(monthlyTotal),
    productiveHours,
    perHour: productiveHours > 0 ? monthlyTotal / productiveHours : 0,
    defaultMarginPct: cfg.defaultMarginPct,
  };
}

/** Custo unitário de cada produto: insumos da ficha + máquina + mão de obra + despesas fixas. */
export async function computeProductCosts(productIds?: number[]): Promise<Map<number, ProductCost>> {
  const prodRows =
    productIds && productIds.length === 0
      ? []
      : productIds
        ? await db.select().from(products).where(inArray(products.id, productIds))
        : await db.select().from(products);

  const ids = prodRows.map((p) => p.id);
  const lines = ids.length
    ? await db
        .select({
          productId: productSupplies.productId,
          quantity: productSupplies.quantity,
          unitCost: supplies.unitCost,
        })
        .from(productSupplies)
        .innerJoin(supplies, eq(supplies.id, productSupplies.supplyId))
        .where(inArray(productSupplies.productId, ids))
    : [];
  const machineRows = await db.select().from(machines);
  const machineCost = new Map(machineRows.map((m) => [m.id, m.hourlyCost]));
  const fixed = await loadFixedCostConfig();

  const result = new Map<number, ProductCost>();
  for (const p of prodRows) {
    const suppliesCost = lines
      .filter((l) => l.productId === p.id)
      .reduce((sum, l) => sum + l.quantity * l.unitCost, 0);
    const hours = p.laborMinutes / 60;
    const mCost = p.machineId ? (machineCost.get(p.machineId) ?? 0) * hours : 0;
    const lCost = p.laborHourlyRate * hours;
    const fCost = fixed.perHour * hours;
    const total = suppliesCost + mCost + lCost + fCost;
    const marginPct = p.marginPct ?? fixed.defaultMarginPct;
    result.set(p.id, {
      suppliesCost: round2(suppliesCost),
      machineCost: round2(mCost),
      laborCost: round2(lCost),
      fixedCost: round2(fCost),
      total: round2(total),
      marginPct,
      suggestedPrice: round2(total * (1 + marginPct / 100)),
    });
  }
  return result;
}
