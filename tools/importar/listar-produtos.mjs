// Gera a lista de produtos para o usuario marcar (markdown com caixas de selecao).
import { readFileSync, writeFileSync } from "fs";
const fichas = JSON.parse(readFileSync("dados/importacao-planilhas/extraido/fichas.json", "utf8"));
const MO = 1500 / 220;
const grupos = [
  ["Agendas, planners e álbuns", /^(AGENDA|PLANNER|ÁLBUM|CADERNETA)/],
  ["Cadernos e blocos", /^(CADERNO|BLOCO|BÍBLIA|LIVRINHO|CONVITES)/],
  ["Canecas e copos", /^(CANECA|COPO|TAÇA|SQUEEZE|GARRAFA)/],
  ["Azulejos e relógio", /^(AZULEJO|RELÓGIO)/],
  ["Camisetas, batas e chinelos", /^(CAMISETA|BATA|JALECO|AVENTAL|CHINELO|KIT BABY|TOALHA)/],
  ["Bolsas, ecobags, sacolas e necessaires", /^(ECOBAG|SACOLA|SAQUINHO|BOLSA|NECESSAIRE|ALMOCHAVEIRO|LIXEIRA)/],
  ["Mesa e escritório", /^(PORTA COPO|MOUSE PAD|CALENDÁRIO|POTINHO|JOGO|CHAVEIRO|MARCA PÁGINA|PLACA|PAINEL|MINI|LOUSA|COFRE|LOGOMARCA)/],
];
const out = {};
const sobras = [];
for (const f of fichas) {
  const mat = f.itens.reduce((s, i) => s + i.custo, 0);
  const total = mat + f.maoDeObraHoras * MO;
  const g = grupos.find(([, re]) => re.test(f.produto));
  const linha = { n: f.codigo, nome: f.produto, itens: f.itens.length, total };
  if (g) (out[g[0]] ??= []).push(linha); else sobras.push(linha);
}
if (sobras.length) out["Outros"] = sobras;
let md = "# Produtos para importar\n\nMarque com [x] os que a MS Bespoke vende. O valor é o custo calculado (materiais + mão de obra).\n";
let chat = "";
for (const [g, ls] of Object.entries(out)) {
  md += `\n## ${g} (${ls.length})\n\n`;
  for (const l of ls) md += `- [ ] ${l.n} · ${l.nome} — R$ ${l.total.toFixed(2).replace(".", ",")} (${l.itens} itens)\n`;
}
writeFileSync("dados/importacao-planilhas/extraido/produtos-para-selecionar.md", md);
for (const [g, ls] of Object.entries(out)) console.log(g, ls.length);
console.log("sem grupo:", sobras.map(s => s.nome).join(" | "));
