// Importa insumos, fichas técnicas e máquinas das planilhas para o banco.
// Simulação por padrão. Para gravar: node --env-file=.env tools/importar/importar.mjs --apply
// Seguro para rodar de novo: só cria o que não existe (por nome) e nunca altera registros existentes.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../api/package.json", import.meta.url));
const pg = require("pg");
const APPLY = process.argv.includes("--apply");

const insumosPlanilha = JSON.parse(readFileSync("dados/importacao-planilhas/extraido/insumos.json", "utf8"));
const fichasPlanilha = JSON.parse(readFileSync("dados/importacao-planilhas/extraido/fichas.json", "utf8"));

// Produtos que a MS Bespoke não vai importar (decisão do usuário).
const EXCLUIR = /^(AZULEJO|RELÓGIO EM AZULEJO)/;
// Nomes usados nas fichas que não batem com a lista de insumos.
const ALIAS = {
  "IMPRESSÃO SUBLIMAÇÃO 100%": "IMPRESSÃO SUBLIMAÇÃO 100% COLORIDA",
  "IMPRESSÃO CANON 5%": "IMPRESSÃO CANON 5% COLORIDA",
  "IMPRESSÃO CANON 100%": "IMPRESSÃO CANON 100% COLORIDA",
  "IMPRESSÃO LASER 100%": "IMPRESSÃO LASER 100% COLORIDA",
  "TOALHA DE MÃO PARA SUBLIMAÇÃO (24X39)": "TOALHA DE MÃO(24X39)",
};
// Valor da hora de mão de obra nas fichas: R$ 1.500 / 220 h.
const HORA_MO = 1500 / 220;

const categoria = (n) =>
  /^(IMPRESSÃO|KIT TONER)/.test(n) ? "Impressão"
  : /^(PAPEL|VINIL|POLASEAL|BOPP|FOIL|FOLHA|MANTA|HOLLER)/.test(n) ? "Papel e filmes"
  : /^(WIRE-O|ELÁSTICO|ILHÓS|REBITE|PASSANTE|CORRENTE|FITA|PINO)/.test(n) ? "Aviamentos e encadernação"
  : /^(SACO|SACOLA|SAQUINHO|ORGANZA|CAIXA|POTE)/.test(n) ? "Embalagem"
  : /^(CANECA|COPO|TAÇA|SQUEEZE|GARRAFA)/.test(n) ? "Canecas e copos"
  : /^(CAMISETA|BABY|BATA|REGATA|CHINELO|ECOBAG|JALECO|AVENTAL|TOALHA|NECESSAIRE|ALMOCHAVEIRO|BOLSA|CAPA|BONÉ)/.test(n) ? "Peças base"
  : "Outros";

// ---- monta o plano ----
const porNome = new Map(insumosPlanilha.map((i) => [i.nome, i]));
const fichas = fichasPlanilha.filter((f) => !EXCLUIR.test(f.produto));
const alertas = [];

// Insumos citados nas fichas que não existem na lista: custo vem da própria ficha.
const insumosUsados = new Map();
for (const f of fichas) {
  for (const it of f.itens) {
    const nome = ALIAS[it.insumo] ?? it.insumo;
    if (insumosUsados.has(nome)) continue;
    const base = porNome.get(nome);
    if (base) insumosUsados.set(nome, { nome, unidade: base.unidade, custoUnitario: base.custoUnitario, fornecedor: base.fornecedor });
    else {
      const unit = it.qtd > 0 ? it.custo / it.qtd : 0;
      insumosUsados.set(nome, { nome, unidade: it.unidade || "UND", custoUnitario: unit, fornecedor: "", semPreco: true });
      alertas.push(`Insumo "${nome}" não tem preço na lista; usei o custo da ficha (R$ ${unit.toFixed(4)}).`);
    }
  }
}

const produtos = fichas.map((f) => {
  // Itens sem quantidade (ex.: jaleco de poliéster) não têm como entrar na ficha.
  const semQtd = f.itens.filter((it) => !(it.qtd > 0));
  const itens = f.itens.filter((it) => it.qtd > 0).map((it) => ({ ...it, insumo: ALIAS[it.insumo] ?? it.insumo }));
  let incompleta = semQtd.length > 0;
  const motivos = semQtd.length ? [`${semQtd.length} itens sem quantidade na planilha`] : [];
  for (const it of itens) {
    const ins = insumosUsados.get(it.insumo);
    if (!(ins.custoUnitario > 0)) { incompleta = true; motivos.push(`"${it.insumo}" sem custo`); }
    // confere: custo da ficha deve ser quantidade x custo unitário
    const calc = it.qtd * ins.custoUnitario;
    // custo nulo = a planilha não achou o insumo; o novo cálculo corrige isso.
    if (it.custo !== null && ins.custoUnitario > 0 && Math.abs(calc - it.custo) > 0.05 + it.custo * 0.02)
      alertas.push(`${f.produto}: "${it.insumo}" a ficha diz R$ ${it.custo.toFixed(2)}, o cálculo dá R$ ${calc.toFixed(2)}.`);
  }
  const materiais = itens.reduce((s, it) => s + it.qtd * insumosUsados.get(it.insumo).custoUnitario, 0);
  if (itens.length <= 2) { incompleta = true; motivos.push("só 1 ou 2 itens na ficha"); }
  if (materiais === 0) { incompleta = true; motivos.push("materiais somam R$ 0,00"); }
  return { nome: f.produto, minutos: Math.round(f.maoDeObraHoras * 60), itens, materiais, incompleta, motivos };
});

// Máquinas do inventário que ainda não existem no app. As que já estão (Cricut Maker, Mimo, encadernadoras) ficam como estão.
const maquinasNovas = [
  { nome: "Laser TTS 20 PRO", tipo: "Corte e gravação a laser", watts: 165, obs: "Potência estimada: 1,5 A x 110 V (inventário só informa a corrente)." },
  { nome: "Laser TTS 55", tipo: "Corte e gravação a laser", watts: 165, obs: "Potência estimada: 1,5 A x 110 V (inventário só informa a corrente)." },
  { nome: "Bomba de ar (laser)", tipo: "Acessório do laser", watts: 165, obs: "Potência estimada: 1,5 A x 110 V." },
  { nome: "Prensa plana", tipo: "Prensa térmica", watts: 1300, obs: "220 V, 1300 W." },
  { nome: "Prensa caneca", tipo: "Prensa térmica", watts: 1300, obs: "220 V, 1300 W." },
  { nome: "Mugpress", tipo: "Prensa térmica", watts: 500, obs: "110 V. O inventário traz 500 na coluna de corrente; confirme se são 500 W." },
  { nome: "Guilhotina", tipo: "Corte de papel", watts: null, obs: "Manual, sem energia." },
  { nome: "Impressora Brother", tipo: "Impressão", watts: 1177, obs: "Potência estimada: 10,7 A x 110 V (pico)." },
  { nome: "Impressora Canon", tipo: "Impressão", watts: 82, obs: "Potência estimada: 0,75 A x 110 V." },
  { nome: "Impressora Epson", tipo: "Impressão (sublimação)", watts: 44, obs: "Potência estimada: 0,4 A x 110 V." },
];
const despesasFixas = ["Aluguel", "Luz", "Água", "Internet", "Contador", "Limpeza", "Marketing", "Folha de pagamento"];

// ---- resumo ----
console.log(APPLY ? "== GRAVANDO ==" : "== SIMULAÇÃO (nada será gravado; use --apply) ==");
console.log(`Insumos a criar: ${insumosUsados.size}`);
console.log(`Produtos a criar: ${produtos.length} (excluídos azulejos e relógio: ${fichasPlanilha.length - fichas.length})`);
console.log(`  marcados como ficha incompleta: ${produtos.filter((p) => p.incompleta).length}`);
console.log(`Máquinas novas: ${maquinasNovas.length}`);
console.log(`Despesas fixas (valor 0, você preenche): ${despesasFixas.length}`);
if (alertas.length) console.log("\nAvisos:\n- " + alertas.join("\n- "));
console.log("\nFichas incompletas:");
for (const p of produtos.filter((p) => p.incompleta)) console.log(`- ${p.nome}: ${p.motivos.join("; ")}`);
if (!APPLY) process.exit(0);

// ---- grava ----
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const c = await pool.connect();
try {
  await c.query("begin");
  const cont = { insumos: 0, produtos: 0, maquinas: 0, despesas: 0, pulados: 0 };

  const idInsumo = new Map();
  for (const ins of insumosUsados.values()) {
    const ex = await c.query("select id from supplies where name = $1", [ins.nome]);
    if (ex.rows.length) { idInsumo.set(ins.nome, ex.rows[0].id); cont.pulados++; continue; }
    const r = await c.query(
      "insert into supplies (name, category, unit, unit_cost, supplier) values ($1,$2,$3,$4,$5) returning id",
      [ins.nome, categoria(ins.nome), ins.unidade.toLowerCase(), ins.custoUnitario.toFixed(4), ins.fornecedor || null],
    );
    idInsumo.set(ins.nome, r.rows[0].id);
    cont.insumos++;
  }

  for (const p of produtos) {
    const ex = await c.query("select id from products where name = $1", [p.nome]);
    if (ex.rows.length) { cont.pulados++; continue; }
    // Entram inativos e sem preço: o catálogo público só mostra o que você ativar.
    const r = await c.query(
      "insert into products (name, labor_minutes, labor_hourly_rate, incomplete_recipe, active, price) values ($1,$2,$3,$4,false,0) returning id",
      [p.nome, p.minutos, HORA_MO.toFixed(2), p.incompleta],
    );
    for (const it of p.itens) {
      await c.query("insert into product_supplies (product_id, supply_id, quantity) values ($1,$2,$3)", [r.rows[0].id, idInsumo.get(it.insumo), it.qtd]);
    }
    cont.produtos++;
  }

  for (const m of maquinasNovas) {
    const ex = await c.query("select id from machines where lower(name) = lower($1)", [m.nome]);
    if (ex.rows.length) { cont.pulados++; continue; }
    await c.query("insert into machines (name, type, notes, hourly_cost, power_watts) values ($1,$2,$3,0,$4)", [m.nome, m.tipo, m.obs, m.watts]);
    cont.maquinas++;
  }

  for (const nome of despesasFixas) {
    const ex = await c.query("select id from fixed_expenses where lower(name) = lower($1)", [nome]);
    if (ex.rows.length) continue;
    await c.query("insert into fixed_expenses (name, amount) values ($1, 0)", [nome]);
    cont.despesas++;
  }
  await c.query("insert into settings (id) values (1) on conflict do nothing");

  await c.query("commit");
  console.log("\nGravado:", cont);
} catch (e) {
  await c.query("rollback");
  console.error("Falhou, nada foi gravado:", e);
  process.exitCode = 1;
} finally {
  c.release();
  await pool.end();
}
