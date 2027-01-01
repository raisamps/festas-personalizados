// Teste ponta a ponta contra a API em execução. Gera token em memória com o JWT_SECRET do .env.
// Cria dados de teste, confere os cálculos e remove tudo no final.
import crypto from "node:crypto";

const SECRET = process.env.JWT_SECRET ?? "dev-only-secret-change-me";
const b64 = (s) => Buffer.from(s).toString("base64url");
const h = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
const p = b64(JSON.stringify({ id: 1, exp: Math.floor(Date.now() / 1000) + 600 }));
const token = `${h}.${p}.${crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;

const call = async (method, path, body) => {
  const r = await fetch(`http://localhost:3100/api${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(data)}`);
  return data;
};
let falhas = 0;
const confere = (nome, obtido, esperado) => {
  const ok = Math.abs(obtido - esperado) < 0.015;
  if (!ok) falhas++;
  console.log(`${ok ? "OK  " : "FALHA"} ${nome}: ${obtido} (esperado ${esperado})`);
};

const cfg0 = await call("GET", "/cost-config");
console.log("Config inicial:", { despesas: cfg0.expenses.length, mensal: cfg0.monthlyTotal, horas: cfg0.productiveHours, margem: cfg0.defaultMarginPct });
const produtos = await call("GET", "/products");
const insumos = await call("GET", "/supplies");
const maquinas = await call("GET", "/machines");
console.log(`Produtos ${produtos.length} | insumos ${insumos.length} | máquinas ${maquinas.length}`);

// 1) Caneca branca simples da planilha: sem despesa fixa, custo = insumos + 0,25 h x 6,82
const caneca = produtos.find((x) => x.name === "CANECA 325 ML BRANCA SIMPLES");
console.log("Caneca:", caneca?.name, caneca?.cost);

// 2) Despesas fixas: R$ 1.200 / 120 h = R$ 10/h
const [aluguel] = cfg0.expenses;
await call("PUT", `/fixed-expenses/${aluguel.id}`, { name: aluguel.name, amount: 1200 });
const cfg1 = await call("PUT", "/cost-config", { productiveHoursPerMonth: 120, defaultMarginPct: 100 });
confere("custo fixo por hora", cfg1.perHour, 10);

const depois = await call("GET", `/products/${caneca.id}`);
const horas = caneca.laborMinutes / 60;
confere("custo fixo da caneca", depois.cost.fixedCost, 10 * horas);
confere("custo total subiu pelo fixo", depois.cost.total, caneca.cost.total + 10 * horas);
confere("preço sugerido = custo x 2", depois.cost.suggestedPrice, depois.cost.total * 2);

// 3) Margem própria do produto
await call("PUT", `/products/${caneca.id}`, { ...depois, recipe: depois.recipe.map((r) => ({ supplyId: r.supplyId, quantity: r.quantity })), marginPct: 50 });
const m50 = await call("GET", `/products/${caneca.id}`);
confere("sugerido com margem 50%", m50.cost.suggestedPrice, m50.cost.total * 1.5);

// 4) Duplicar: mesma ficha, nasce inativa
const { id: copiaId } = await call("POST", `/products/${caneca.id}/duplicate`);
const copia = await call("GET", `/products/${copiaId}`);
console.log("Cópia:", copia.name, "| ativa:", copia.active, "| itens:", copia.recipe.length, "(original", m50.recipe.length + ")");
if (copia.active || copia.recipe.length !== m50.recipe.length) falhas++;

// 5) Alterar a cópia (incluir e excluir item) não mexe no original
const extra = insumos.find((i) => i.name === "WIRE-O 3/8");
const novaFicha = [...copia.recipe.slice(1).map((r) => ({ supplyId: r.supplyId, quantity: r.quantity })), { supplyId: (extra ?? insumos[0]).id, quantity: 3 }];
await call("PUT", `/products/${copiaId}`, { ...copia, recipe: novaFicha });
const copia2 = await call("GET", `/products/${copiaId}`);
const orig2 = await call("GET", `/products/${caneca.id}`);
console.log(`Cópia agora com ${copia2.recipe.length} itens; original continua com ${orig2.recipe.length}`);
if (orig2.recipe.length !== m50.recipe.length) falhas++;

// 6) Pedido grava o custo com fixo e baixa o estoque (cliente de teste)
const cli = await call("POST", "/customers", { name: "TESTE AUTOMATICO" });
const ped = await call("POST", "/orders", { customerId: cli.id, items: [{ productId: caneca.id, description: caneca.name, quantity: 2, unitPrice: 40 }] });
const pedido = await call("GET", `/orders/${ped.id ?? ped.order?.id}`);
confere("custo do item no pedido = custo total do produto", pedido.items[0].unitCost, m50.cost.total);

// limpeza
await call("DELETE", `/orders/${pedido.id}`).catch(() => {});
await call("DELETE", `/customers/${cli.id}`).catch(() => {});
await call("DELETE", `/products/${copiaId}`);
await call("PUT", `/products/${caneca.id}`, { ...m50, recipe: m50.recipe.map((r) => ({ supplyId: r.supplyId, quantity: r.quantity })), marginPct: null });
await call("PUT", `/fixed-expenses/${aluguel.id}`, { name: aluguel.name, amount: 0 });
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo. Dados de teste removidos e despesas voltaram a zero.");
process.exitCode = falhas ? 1 : 0;
