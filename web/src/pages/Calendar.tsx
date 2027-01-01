import { useState } from "react";
import { del, fmtDate, get, num, post, put, today } from "../api";
import { ErrorBox, Field, Modal, PageHead, useLoad } from "../ui";

type Freq = "none" | "daily" | "weekly" | "monthly" | "yearly";
interface Series { date: string; freq: Freq; interval: number; weekdays: number[]; until: string | null }
interface Ev {
  kind: "entrega" | "festa" | "manual"; id: number; date: string; title: string; orderId?: number;
  startTime?: string | null; endTime?: string | null; category?: string; notes?: string | null; done?: boolean; series?: Series;
}
interface Form {
  id?: number; title: string; date: string; startTime: string; endTime: string; category: string; notes: string;
  freq: Freq; interval: string; weekdays: number[]; until: string;
  /** Escopo escolhido ao editar uma série e o dia da ocorrência. */
  scope?: Scope; occurrenceDate?: string; recurring?: boolean;
}
type Scope = "this" | "following" | "all";

const iso = (d: Date) => d.toLocaleDateString("sv-SE");
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const CATEGORIES: Record<string, string> = {
  tarefa: "Tarefa", fixo: "Horário fixo", producao: "Produção", divulgacao: "Divulgação",
  atendimento: "Atendimento", compras: "Compras", entrega: "Entrega", pessoal: "Pessoal",
};
const FREQ_UNIT: Record<Exclude<Freq, "none">, string> = { daily: "dia(s)", weekly: "semana(s)", monthly: "mês(es)", yearly: "ano(s)" };
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const hourOf = (t?: string | null) => (t ? Number(t.slice(0, 2)) : null);

function describeSeries(s: Series) {
  if (s.freq === "none") return "";
  const every = s.interval > 1 ? `a cada ${s.interval} ${FREQ_UNIT[s.freq]}` : { daily: "todo dia", weekly: "toda semana", monthly: "todo mês", yearly: "todo ano" }[s.freq];
  const days = s.freq === "weekly" && s.weekdays.length ? ` (${s.weekdays.map((d) => WEEKDAYS[d].slice(0, 3)).join(", ")})` : "";
  return `${every}${days}${s.until ? ` até ${fmtDate(s.until)}` : ""}`;
}

const emptyForm = (date: string, hour?: number): Form => ({
  title: "", date, startTime: hour === undefined ? "" : hh(hour), endTime: hour === undefined ? "" : hh(Math.min(hour + 1, 23)),
  category: "tarefa", notes: "", freq: "none", interval: "1", weekdays: [], until: "",
});

export default function CalendarPage() {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const first = iso(cursor);
  const last = iso(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0));
  const { data, error, reload } = useLoad(() => get<Ev[]>(`/calendar?from=${first}&to=${last}`), [first, last]);
  const [err, setErr] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [ask, setAsk] = useState<{ ev: Ev; action: "edit" | "delete" } | null>(null);

  const offset = cursor.getDay();
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const dateOf = (d: number) => iso(new Date(cursor.getFullYear(), cursor.getMonth(), d));
  const byDate = (date: string) => (data ?? []).filter((e) => e.date === date);

  function openNew(date: string, hour?: number) { setErr(""); setForm(emptyForm(date, hour)); }

  function formFrom(ev: Ev, scope: Scope): Form {
    const s = ev.series;
    const recurring = !!s && s.freq !== "none";
    return {
      id: ev.id, title: ev.title, date: recurring && scope === "all" ? s!.date : ev.date, startTime: ev.startTime ?? "", endTime: ev.endTime ?? "",
      category: ev.category ?? "tarefa", notes: ev.notes ?? "", freq: s?.freq ?? "none", interval: String(s?.interval ?? 1),
      weekdays: s?.weekdays ?? [], until: s?.until ?? "", scope, occurrenceDate: ev.date, recurring,
    };
  }

  function startEdit(ev: Ev) {
    setErr("");
    if (ev.series && ev.series.freq !== "none") setAsk({ ev, action: "edit" });
    else setForm(formFrom(ev, "all"));
  }

  async function remove(ev: Ev, scope: Scope) {
    setErr("");
    try {
      await del(`/calendar/events/${ev.id}?scope=${scope}&occurrenceDate=${ev.date}`);
      await reload();
    } catch (e) { setErr((e as Error).message); }
  }

  function startDelete(ev: Ev) {
    setErr("");
    if (ev.series && ev.series.freq !== "none") setAsk({ ev, action: "delete" });
    else if (window.confirm(`Excluir "${ev.title}"?`)) void remove(ev, "all");
  }

  async function toggleDone(ev: Ev) {
    try { await post(`/calendar/events/${ev.id}/done`, { date: ev.date, done: !ev.done }); await reload(); }
    catch (e) { setErr((e as Error).message); }
  }

  async function save() {
    if (!form) return;
    setErr("");
    const body = {
      title: form.title.trim(), date: form.date, notes: form.notes || null,
      startTime: form.startTime || null, endTime: form.endTime || null, category: form.category,
      freq: form.freq, interval: Math.max(1, Math.round(num(form.interval)) || 1),
      weekdays: form.freq === "weekly" ? form.weekdays : [], until: form.freq === "none" ? null : form.until || null,
    };
    try {
      if (form.id) await put(`/calendar/events/${form.id}`, { ...body, scope: form.scope ?? "all", occurrenceDate: form.occurrenceDate });
      else await post("/calendar/events", body);
      setForm(null);
      await reload();
    } catch (e) { setErr((e as Error).message); }
  }

  const set = (patch: Partial<Form>) => form && setForm({ ...form, ...patch });
  const dayEvents = day ? byDate(day) : [];
  const allDay = dayEvents.filter((e) => e.kind !== "manual" || !e.startTime);
  const timed = dayEvents.filter((e) => e.kind === "manual" && e.startTime);

  const chip = (e: Ev) => `ev ${e.kind === "manual" ? `cat-${e.category ?? "tarefa"}` : e.kind}${e.done ? " done" : ""}`;

  return (
    <>
      <PageHead title="Calendário">
        <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>←</button>{" "}
        <b style={{ display: "inline-block", minWidth: 150, textAlign: "center" }}>{MONTHS[cursor.getMonth()]} {cursor.getFullYear()}</b>{" "}
        <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>→</button>{" "}
        <button style={{ marginLeft: 8 }} onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Hoje</button>{" "}
        <button className="primary" style={{ marginLeft: 12 }} onClick={() => openNew(day ?? today())}>Nova tarefa</button>
      </PageHead>
      <ErrorBox message={error || (form || ask ? "" : err)} />
      <p className="muted">
        Clique em um dia para ver as 24 horas e registrar tarefas. Entregas e festas dos pedidos aparecem sozinhas; pedidos entregues ou cancelados não aparecem.
      </p>
      <div className="cal">
        {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => <div key={d} className="dow">{d}</div>)}
        {cells.map((d, i) => {
          if (d === null) return <div key={i} className="day out" />;
          const date = dateOf(d);
          const list = byDate(date);
          return (
            <div key={i} className={`day clickable ${date === today() ? "today" : ""}`} onClick={() => { setErr(""); setDay(date); }}>
              <b>{d}</b>
              {list.slice(0, 3).map((e) => (
                <span key={`${e.kind}${e.id}`} className={chip(e)} title={e.title}>{e.startTime ? `${e.startTime} ` : ""}{e.title}</span>
              ))}
              {list.length > 3 && <span className="muted">+{list.length - 3} mais</span>}
            </div>
          );
        })}
      </div>

      {day && (
        <Modal title={`${WEEKDAYS[new Date(`${day}T12:00:00`).getDay()]}, ${fmtDate(day)}`} onClose={() => setDay(null)}>
          <ErrorBox message={form || ask ? "" : err} />
          <div className="actions" style={{ marginTop: 0, marginBottom: 8 }}>
            <button onClick={() => setDay(iso(new Date(new Date(`${day}T12:00:00`).getTime() - 86_400_000))) }>← Dia anterior</button>
            <button onClick={() => setDay(iso(new Date(new Date(`${day}T12:00:00`).getTime() + 86_400_000))) }>Dia seguinte →</button>
            <button className="primary" onClick={() => openNew(day)}>Nova tarefa</button>
          </div>

          <div className="slot allday">
            <div className="hour">Dia todo</div>
            <div className="slot-body">
              {allDay.map((e) => <EventRow key={`${e.kind}${e.id}`} ev={e} chipClass={chip(e)} onEdit={startEdit} onDelete={startDelete} onDone={toggleDone} />)}
              {!allDay.length && <span className="muted">Nada marcado para o dia todo.</span>}
            </div>
            <button className="sm" onClick={() => openNew(day)}>+</button>
          </div>

          <div className="timeline">
            {HOURS.map((h) => {
              const starting = timed.filter((e) => hourOf(e.startTime) === h);
              const continuing = timed.filter((e) => {
                const s = hourOf(e.startTime)!;
                const end = e.endTime ? (e.endTime.endsWith(":00") ? hourOf(e.endTime)! : hourOf(e.endTime)! + 1) : s + 1;
                return s < h && h < end;
              });
              return (
                <div key={h} className="slot">
                  <div className="hour">{hh(h)}</div>
                  <div className="slot-body">
                    {starting.map((e) => <EventRow key={`${e.kind}${e.id}`} ev={e} chipClass={chip(e)} onEdit={startEdit} onDelete={startDelete} onDone={toggleDone} />)}
                    {continuing.map((e) => <span key={`c${e.id}`} className={`${chip(e)} cont`}>↳ {e.title}</span>)}
                  </div>
                  <button className="sm" title={`Nova tarefa às ${hh(h)}`} onClick={() => openNew(day, h)}>+</button>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {ask && (
        <Modal title={ask.action === "edit" ? "Editar tarefa que se repete" : "Excluir tarefa que se repete"} onClose={() => setAsk(null)}>
          <p><b>{ask.ev.title}</b> · {describeSeries(ask.ev.series!)}</p>
          <p className="muted">O que você quer {ask.action === "edit" ? "alterar" : "excluir"}?</p>
          {([
            ["this", `Só este dia (${fmtDate(ask.ev.date)})`],
            ["following", "Este dia e os próximos"],
            ["all", "Todas as repetições"],
          ] as [Scope, string][]).map(([scope, label]) => (
            <button key={scope} style={{ display: "block", width: "100%", textAlign: "left", marginBottom: 8 }} className={ask.action === "delete" ? "danger" : ""}
              onClick={() => {
                const { ev, action } = ask;
                setAsk(null);
                if (action === "edit") setForm(formFrom(ev, scope));
                else void remove(ev, scope);
              }}>{label}</button>
          ))}
          <div className="actions"><button onClick={() => setAsk(null)}>Cancelar</button></div>
        </Modal>
      )}

      {form && (
        <Modal title={form.id ? "Editar tarefa" : "Nova tarefa"} onClose={() => setForm(null)}>
          <ErrorBox message={err} />
          {form.recurring && form.scope && form.scope !== "all" && (
            <p className="muted">{form.scope === "this" ? `Alterando só o dia ${fmtDate(form.occurrenceDate!)}.` : `Alterando ${fmtDate(form.occurrenceDate!)} e os próximos.`}</p>
          )}
          <div className="row">
            <Field label="Título"><input value={form.title} onChange={(e) => set({ title: e.target.value })} autoFocus /></Field>
            <Field label="Tipo">
              <select value={form.category} onChange={(e) => set({ category: e.target.value })}>
                {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
          </div>
          <div className="row">
            <Field label={form.freq === "none" ? "Data" : "Primeiro dia"}><input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} /></Field>
            <Field label="Início (vazio = dia todo)"><input type="time" value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} /></Field>
            <Field label="Fim"><input type="time" value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} disabled={!form.startTime} /></Field>
          </div>

          <div className="row">
            <Field label="Repetição">
              <select value={form.freq} onChange={(e) => set({ freq: e.target.value as Freq, weekdays: e.target.value === "weekly" && !form.weekdays.length && form.date ? [new Date(`${form.date}T12:00:00`).getDay()] : form.weekdays })}>
                <option value="none">Não repete</option>
                <option value="daily">Diária</option>
                <option value="weekly">Semanal</option>
                <option value="monthly">Mensal</option>
                <option value="yearly">Anual</option>
              </select>
            </Field>
            {form.freq !== "none" && (
              <Field label={`A cada quantos ${FREQ_UNIT[form.freq]}`}><input type="number" min={1} max={99} value={form.interval} onChange={(e) => set({ interval: e.target.value })} /></Field>
            )}
            {form.freq !== "none" && (
              <Field label="Repetir até (vazio = sem fim)"><input type="date" value={form.until} onChange={(e) => set({ until: e.target.value })} /></Field>
            )}
          </div>
          {form.freq === "weekly" && (
            <div style={{ marginBottom: 12 }}>
              <label>Dias da semana</label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {WEEKDAYS.map((n, i) => (
                  <button key={n} type="button" className={`sm ${form.weekdays.includes(i) ? "primary" : ""}`}
                    onClick={() => set({ weekdays: form.weekdays.includes(i) ? form.weekdays.filter((x) => x !== i) : [...form.weekdays, i].sort() })}>{n.slice(0, 3)}</button>
                ))}
              </div>
            </div>
          )}
          <Field label="Observações"><textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
          <div className="actions">
            <button onClick={() => setForm(null)}>Cancelar</button>
            <button className="primary" onClick={save} disabled={!form.title.trim() || !form.date}>Salvar</button>
          </div>
        </Modal>
      )}
    </>
  );
}

function EventRow({ ev, chipClass, onEdit, onDelete, onDone }: {
  ev: Ev; chipClass: string; onEdit: (e: Ev) => void; onDelete: (e: Ev) => void; onDone: (e: Ev) => void;
}) {
  if (ev.kind !== "manual") return <span className={chipClass} title="Vem dos pedidos">{ev.title}</span>;
  const repeat = ev.series && ev.series.freq !== "none" ? describeSeries(ev.series) : "";
  return (
    <div className={`${chipClass} row-ev`}>
      <input type="checkbox" checked={!!ev.done} onChange={() => onDone(ev)} title="Concluída" style={{ width: "auto" }} />
      <span className="ev-text" onClick={() => onEdit(ev)} title="Clique para editar">
        <b>{ev.startTime ? `${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ""} ` : ""}</b>{ev.title}
        <small>{CATEGORIES[ev.category ?? "tarefa"]}{repeat ? ` · ${repeat}` : ""}{ev.notes ? ` · ${ev.notes}` : ""}</small>
      </span>
      <button className="sm" onClick={() => onEdit(ev)}>Editar</button>
      <button className="sm danger" onClick={() => onDelete(ev)}>Excluir</button>
    </div>
  );
}
