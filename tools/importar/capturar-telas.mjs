// Captura telas do app autenticado (token de teste em memória) usando o Edge via CDP.
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const SECRET = process.env.JWT_SECRET ?? "dev-only-secret-change-me";
const b64 = (s) => Buffer.from(s).toString("base64url");
const h = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
const p = b64(JSON.stringify({ id: 1, exp: Math.floor(Date.now() / 1000) + 900 }));
const token = `${h}.${p}.${crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
const API = "http://localhost:3100/api";
const api = (method, path, body) =>
  fetch(API + path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => (r.status === 204 ? null : r.json()));

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const port = 9334;
mkdirSync("dados/capturas", { recursive: true });
const edge = spawn(EDGE, [`--remote-debugging-port=${port}`, "--headless=new", "--window-size=1400,1100", "--user-data-dir=" + process.env.TEMP + "\\edge-cap2", "about:blank"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 3000));
const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.result.value;
const shot = async (nome) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`dados/capturas/${nome}.png`, Buffer.from(r.result.data, "base64")); console.log("capturado", nome); };
const clicar = (texto) => ev(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>x.textContent.trim()===${JSON.stringify(texto)}); if(b){b.click();return true} return false })()`);
const ir = async (url) => { await send("Page.navigate", { url: "http://localhost:3100" + url }); await wait(1800); };

// tarefas de exemplo só para a captura; removidas no final
const hoje = new Date().toLocaleDateString("sv-SE");
const criadas = [];
for (const t of [
  { title: "Levar filhos à escola", startTime: "07:00", endTime: "08:00", category: "fixo", freq: "weekly", weekdays: [1, 2, 3, 4, 5] },
  { title: "Produzir pedido de cadernos", startTime: "09:00", endTime: "12:00", category: "producao", freq: "weekly", weekdays: [1, 3] },
  { title: "Postar no Instagram", startTime: "15:00", endTime: "15:30", category: "divulgacao", freq: "daily" },
  { title: "Comprar insumos", category: "compras", freq: "none" },
]) criadas.push((await api("POST", "/calendar/events", { date: hoje, interval: 1, ...t })).id);

try {
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1100, deviceScaleFactor: 1, mobile: false });
  await ir("/");
  await ev(`localStorage.setItem('festas_token', ${JSON.stringify(token)})`);
  await ir("/");
  console.log("menu:", await ev(`[...document.querySelectorAll('.side a')].map(a=>a.textContent.trim()).join(' | ')`));
  await shot("inicio");

  await ir("/marketing");
  await shot("marketing");
  await clicar("Mensagens de WhatsApp"); await wait(600);
  await shot("marketing-whatsapp");

  await ir("/pedidos");
  console.log("abas pedidos:", await ev(`[...document.querySelectorAll('.tabs button')].map(a=>a.textContent.trim()).join(' | ')`));
  await shot("orcamentos");
  await clicar("Pedidos"); await wait(800);
  await shot("pedidos");

  await ir("/calendario");
  await shot("calendario");
  await ev(`(() => { const d=[...document.querySelectorAll('.cal .day.today')][0]; d && d.click(); })()`);
  await wait(800);
  await ev(`document.querySelector('.overlay').scrollTo(0, 0)`);
  await shot("calendario-dia");
  await ev(`document.querySelector('.overlay').scrollTo(0, 400)`);
  await wait(300);
  await shot("calendario-dia-manha");
  await clicar("Excluir"); await wait(500);
  await shot("calendario-excluir-serie");
} finally {
  ws.close();
  edge.kill();
  for (const i of criadas) await api("DELETE", `/calendar/events/${i}?scope=all`);
  console.log("tarefas de exemplo removidas");
}
