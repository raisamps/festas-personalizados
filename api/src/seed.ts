import { db, occasions, supplies, machines, products, productSupplies, type Line } from "./db/index.js";

const OCCASIONS: [string, Line][] = [
  ["Casamentos e celebrações", "casamentos"],
  ["Casamento", "casamentos"],
  ["Corporativo e agências", "corporativo"],
  ["Corporativo", "corporativo"],
  ["Batizado", "festas"],
  ["Formatura", "festas"],
  ["Natal", "festas"],
  ["Aniversário", "festas"],
  ["Chá de bebê", "festas"],
  ["Páscoa", "festas"],
  ["Dia das Mães", "festas"],
];

await db.insert(occasions).values(OCCASIONS.map(([name, line]) => ({ name, line }))).onConflictDoNothing();
console.log(`Ocasiões garantidas: ${OCCASIONS.length}`);

// Dados de demonstração só com --demo (para testar as telas; apague depois).
if (process.argv.includes("--demo")) {
  const [mach] = await db.insert(machines).values({ name: "Máquina de corte (exemplo)", type: "Corte", hourlyCost: 4 }).returning();
  const [papel, fita, cola] = await db
    .insert(supplies)
    .values([
      { name: "Papel couchê 250g (A4)", category: "Papel", unit: "folha", stockQty: 200, minQty: 50, unitCost: 0.8 },
      { name: "Fita de cetim 10mm", category: "Aviamento", unit: "m", stockQty: 30, minQty: 10, unitCost: 0.6 },
      { name: "Cola branca", category: "Cola", unit: "ml", stockQty: 500, minQty: 100, unitCost: 0.02 },
    ])
    .returning();
  const [occ] = await db.select().from(occasions).limit(1);
  const [prod] = await db
    .insert(products)
    .values({
      name: "Tag de lembrancinha (exemplo)",
      occasionId: occ?.id,
      machineId: mach.id,
      price: 3.5,
      laborMinutes: 5,
      laborHourlyRate: 20,
    })
    .returning();
  await db.insert(productSupplies).values([
    { productId: prod.id, supplyId: papel.id, quantity: 0.25 },
    { productId: prod.id, supplyId: fita.id, quantity: 0.2 },
    { productId: prod.id, supplyId: cola.id, quantity: 2 },
  ]);
  console.log("Dados de demonstração criados.");
}

process.exit(0);
