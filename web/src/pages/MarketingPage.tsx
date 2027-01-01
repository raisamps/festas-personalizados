import { useState } from "react";
import { fmtDate, get, put } from "../api";
import { ErrorBox, useLoad } from "../ui";
import MarketingTools from "./Marketing";

interface Section { key: string; title: string; hint: string; content: string; updatedAt: string | null }

function SectionCard({ s, onSaved }: { s: Section; onSaved: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const value = text ?? s.content;
  const dirty = text !== null && text !== s.content;

  async function save() {
    setBusy(true); setErr("");
    try { await put(`/strategy/${s.key}`, { content: value }); setText(null); onSaved(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{s.title}</h2>
        <span className="muted">{s.updatedAt ? `Salvo em ${fmtDate(s.updatedAt.slice(0, 10))}` : "Ainda não salvo"}</span>
      </div>
      <p className="muted">{s.hint}</p>
      <ErrorBox message={err} />
      <textarea rows={Math.max(5, Math.min(16, value.split("\n").length + 1))} value={value} onChange={(e) => setText(e.target.value)} placeholder="Escreva aqui. Você pode enviar o material e eu ajudo a organizar." />
      <div className="actions">
        {dirty && <button onClick={() => setText(null)}>Descartar</button>}
        <button className="primary" disabled={!dirty || busy} onClick={save}>{busy ? "Salvando..." : "Salvar"}</button>
      </div>
    </div>
  );
}

type Tab = "estrategia" | "scripts";

export default function MarketingPage() {
  const [tab, setTab] = useState<Tab>("estrategia");
  const strategy = useLoad(() => get<Section[]>("/strategy"));

  return (
    <>
      <div className="head"><h1>Marketing</h1></div>
      <div className="tabs">
        <button className={tab === "estrategia" ? "on" : ""} onClick={() => setTab("estrategia")}>Estratégia da empresa</button>
        <button className={tab === "scripts" ? "on" : ""} onClick={() => setTab("scripts")}>Mensagens de WhatsApp</button>
      </div>
      {tab === "estrategia" && (
        <>
          <p className="muted">Missão, visão, valores, marketing e planejamento. Os textos de essência e valores vieram do brandbook; os demais estão vazios, para você preencher. As tarefas do planejamento ficam no Calendário.</p>
          <ErrorBox message={strategy.error} />
          {(strategy.data ?? []).map((s) => <SectionCard key={s.key} s={s} onSaved={() => void strategy.reload()} />)}
        </>
      )}
      {tab === "scripts" && <MarketingTools view="whatsapp" />}
    </>
  );
}
