// Extrai insumos (aba MP) e fichas tecnicas (aba Ficha Tecnica) do dump da planilha
// PRECIFICACAO GR ESTUDIO FINAL.xlsx e grava JSON limpo em dados/importacao-planilhas/extraido/.
// Uso: node tools/importar/extrair-planilha.mjs <pasta-do-dump>
import { readFileSync, writeFileSync, mkdirSync } from "fs";

const dump = process.argv[2];
if (!dump) { console.error("Informe a pasta do dump (contendo data.txt)"); process.exit(1); }
const lines = readFileSync(dump + "/data.txt", "utf8").split(/\r?\n/);

function lerAba(nome) {
  const rows = {};
  const re = new RegExp("^\\[/" + nome + "/row\\[(\\d+)\\]\\] (.*)$");
  for (const l of lines) {
    const m = l.match(re);
    if (!m) continue;
    const r = (rows[+m[1]] = {});
    for (const c of m[2].split("\t")) {
      const i = c.indexOf("=");
      if (i < 0) continue;
      const v = c.slice(i + 1).trim();
      if (v !== "") r[c.slice(0, i).replace(/\d+$/, "")] = v;
    }
  }
  return rows;
}

// ---- Insumos (MP) ----
const mp = lerAba("MP");
const insumos = [];
for (const [n, r] of Object.entries(mp)) {
  if (+n < 8 || !r.C || !/^\d+$/.test(r.B ?? "")) continue;
  if (/^CUSTO FIXO/.test(r.C) || r.C === "MAO DE OBRA") continue;
  const unitCost = Number(r.G);
  if (!(unitCost > 0)) continue;
  insumos.push({
    nome: r.C,
    unidade: r.D || "UND",
    qtdCompra: Number(r.E) || 1,
    precoCompra: Number(r.F) || unitCost,
    custoUnitario: unitCost,
    fornecedor: ["IMPÉRIO DA SUBLIMAÇÃO", "BRASKO", "REI DA SUBLIMAÇÃO"].includes(r.H) ? r.H : "",
  });
}

// ---- Fichas tecnicas ----
const ft = lerAba("Ficha Técnica");
const grupos = [["B", "C", "D", "E", "F"], ["H", "I", "J", "K", "L"], ["N", "O", "P", "Q", "R"]];
const maxRow = Math.max(...Object.keys(ft).map(Number));
const fichas = [];
for (let n = 1; n <= maxRow; n++) {
  const row = ft[n];
  if (!row) continue;
  for (const [cod, nome, qtd, und, custo] of grupos) {
    const prox = ft[n + 1];
    if (!(row[cod] && /^\d+$/.test(row[cod]) && row[nome] && prox && prox[nome] === "MATÉRIA PRIMA")) continue;
    const itens = [];
    let maoDeObraHoras = 0;
    for (let k = n + 2; k < n + 40 && ft[k]; k++) {
      const it = ft[k];
      if (it[nome] === undefined && it[cod] && /^\d+$/.test(it[cod])) break;
      if (!it[nome] || it[nome] === "MATÉRIA PRIMA") continue;
      if (it[nome] === "MAO DE OBRA") { maoDeObraHoras = Number(it[qtd]) || 0; continue; }
      itens.push({ insumo: it[nome], qtd: Number(it[qtd]), unidade: (it[und] || "").trim(), custo: Number(it[custo]) });
    }
    const produto = row[nome].replace(/^\d+\s*/, "").trim();
    fichas.push({ codigo: +row[cod], produto, maoDeObraHoras, itens });
  }
}
const reais = fichas.filter(f => f.produto && !/^PRODUTO \d+$/.test(f.produto) && f.itens.length > 0);

// confere se todo insumo da ficha existe na lista de insumos
const nomes = new Set(insumos.map(i => i.nome));
const faltando = [...new Set(reais.flatMap(f => f.itens.map(i => i.insumo)).filter(n => !nomes.has(n)))];

mkdirSync("dados/importacao-planilhas/extraido", { recursive: true });
writeFileSync("dados/importacao-planilhas/extraido/insumos.json", JSON.stringify(insumos, null, 1));
writeFileSync("dados/importacao-planilhas/extraido/fichas.json", JSON.stringify(reais, null, 1));
console.log(`insumos: ${insumos.length} | fichas com materiais: ${reais.length} | insumos citados e fora da lista: ${faltando.length}`);
if (faltando.length) console.log(faltando.join("\n"));
