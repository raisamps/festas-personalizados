// Teste do calendário (recorrência, edição e exclusão por escopo), da estratégia e do painel, contra a API em execução.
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
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}: ${JSON.stringify(obtido)}${ok ? "" : ` (esperado ${JSON.stringify(esperado)})`}`);
};
const dias = async (id, from, to) =>
  (await call("GET", `/calendar?from=${from}&to=${to}`)).filter((e) => e.kind === "manual" && e.id === id).map((e) => e.date);

const criados = [];
try {
  // Semanal: segunda e quarta, a partir de seg 2030-01-07, até 2030-01-31.
  const s = await call("POST", "/calendar/events", {
    title: "TESTE semanal", date: "2030-01-07", startTime: "09:00", endTime: "10:00", category: "producao",
    freq: "weekly", interval: 1, weekdays: [1, 3], until: "2030-01-31",
  });
  criados.push(s.id);
  confere("semanal seg+qua em janeiro", await dias(s.id, "2030-01-01", "2030-02-28"),
    ["2030-01-07", "2030-01-09", "2030-01-14", "2030-01-16", "2030-01-21", "2030-01-23", "2030-01-28", "2030-01-30"]);

  // A cada 2 semanas
  const q = await call("POST", "/calendar/events", { title: "TESTE quinzenal", date: "2030-01-07", freq: "weekly", interval: 2, weekdays: [1], until: "2030-02-28" });
  criados.push(q.id);
  confere("quinzenal", await dias(q.id, "2030-01-01", "2030-02-28"), ["2030-01-07", "2030-01-21", "2030-02-04", "2030-02-18"]);

  // Mensal no dia 31: meses curtos caem no último dia
  const m = await call("POST", "/calendar/events", { title: "TESTE mensal 31", date: "2030-01-31", freq: "monthly", interval: 1, until: "2030-04-30" });
  criados.push(m.id);
  confere("mensal dia 31", await dias(m.id, "2030-01-01", "2030-04-30"), ["2030-01-31", "2030-02-28", "2030-03-31", "2030-04-30"]);

  // Diário a cada 3 dias
  const d = await call("POST", "/calendar/events", { title: "TESTE diario", date: "2030-03-01", freq: "daily", interval: 3, until: "2030-03-10" });
  criados.push(d.id);
  confere("a cada 3 dias", await dias(d.id, "2030-03-01", "2030-03-31"), ["2030-03-01", "2030-03-04", "2030-03-07", "2030-03-10"]);

  // Anual
  const a = await call("POST", "/calendar/events", { title: "TESTE anual", date: "2030-05-10", freq: "yearly", interval: 1 });
  criados.push(a.id);
  confere("anual (2 anos)", await dias(a.id, "2030-01-01", "2031-12-31"), ["2030-05-10", "2031-05-10"]);

  // Excluir só um dia da série semanal
  await call("DELETE", `/calendar/events/${s.id}?scope=this&occurrenceDate=2030-01-14`);
  confere("excluir só 14/01", (await dias(s.id, "2030-01-01", "2030-02-28")).includes("2030-01-14"), false);
  confere("restantes continuam", (await dias(s.id, "2030-01-01", "2030-02-28")).length, 7);

  // Editar só um dia: vira avulsa e a série perde esse dia
  const unica = await call("PUT", `/calendar/events/${s.id}`, {
    scope: "this", occurrenceDate: "2030-01-16", title: "TESTE só este dia", date: "2030-01-16", startTime: "14:00", endTime: "15:00", category: "atendimento", freq: "none",
  });
  criados.push(unica.id);
  confere("série perdeu 16/01", (await dias(s.id, "2030-01-01", "2030-02-28")).includes("2030-01-16"), false);
  confere("avulsa criada às 14h", (await call("GET", "/calendar?from=2030-01-16&to=2030-01-16")).find((e) => e.id === unica.id)?.startTime, "14:00");

  // Editar este e os próximos: a série antiga termina na véspera, a nova começa no dia
  const nova = await call("PUT", `/calendar/events/${s.id}`, {
    scope: "following", occurrenceDate: "2030-01-23", title: "TESTE novo horário", date: "2030-01-23", startTime: "16:00", endTime: "17:00",
    category: "producao", freq: "weekly", interval: 1, weekdays: [1, 3], until: "2030-01-31",
  });
  criados.push(nova.id);
  confere("série antiga termina antes de 23/01", (await dias(s.id, "2030-01-01", "2030-02-28")).filter((x) => x >= "2030-01-23"), []);
  confere("série nova a partir de 23/01", await dias(nova.id, "2030-01-01", "2030-02-28"), ["2030-01-23", "2030-01-28", "2030-01-30"]);

  // Excluir este e os próximos
  await call("DELETE", `/calendar/events/${q.id}?scope=following&occurrenceDate=2030-02-04`);
  confere("quinzenal cortada em 04/02", await dias(q.id, "2030-01-01", "2030-02-28"), ["2030-01-07", "2030-01-21"]);

  // Concluir uma ocorrência
  await call("POST", `/calendar/events/${d.id}/done`, { date: "2030-03-04", done: true });
  const ev = (await call("GET", "/calendar?from=2030-03-01&to=2030-03-10")).filter((e) => e.id === d.id);
  confere("concluída só 04/03", ev.filter((e) => e.done).map((e) => e.date), ["2030-03-04"]);

  // Excluir tudo
  await call("DELETE", `/calendar/events/${m.id}?scope=all`);
  confere("mensal excluída", await dias(m.id, "2030-01-01", "2030-04-30"), []);

  // Validações
  const erro = await call("POST", "/calendar/events", { title: "x", date: "2030-01-01", startTime: "10:00", endTime: "09:00" }).then(() => "aceitou", (e) => e.message.includes("400") ? "recusou" : e.message);
  confere("fim antes do início é recusado", erro, "recusou");

  // Estratégia
  const est = await call("GET", "/strategy");
  confere("seções da estratégia", est.map((x) => x.key), ["essencia", "missao", "visao", "valores", "marketing", "planejamento"]);
  await call("PUT", "/strategy/missao", { content: "TESTE" });
  confere("salvar missão", (await call("GET", "/strategy")).find((x) => x.key === "missao").content, "TESTE");
  await call("DELETE", "/strategy/missao");
  confere("missão volta ao vazio", (await call("GET", "/strategy")).find((x) => x.key === "missao").content, "");

  // Painel
  const dash = await call("GET", "/dashboard");
  console.log("Painel:", JSON.stringify({ quotes: dash.quotes, late: dash.lateOrders, month: dash.month, ticket: dash.averageTicket, top: dash.topProducts.length }));
} finally {
  for (const id of criados) await call("DELETE", `/calendar/events/${id}?scope=all`).catch(() => {});
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo. Tarefas de teste removidas.");
process.exitCode = falhas ? 1 : 0;
