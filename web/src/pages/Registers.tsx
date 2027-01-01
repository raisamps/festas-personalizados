import { useState } from "react";
import { del, get, LINE_LABEL, num, patch, post, put, type CostConfig, type Customer, type Line, type Machine, type Occasion } from "../api";
import { brl, machineHourly } from "../api";
import { ErrorBox, Field, Modal, PageHead, confirmDelete, useLoad } from "../ui";

type Tab = "maquinas" | "fixas" | "ocasioes" | "clientes";

export default function Registers() {
  const [tab, setTab] = useState<Tab>("maquinas");
  const [err, setErr] = useState("");
  return (
    <>
      <PageHead title="Cadastros" />
      <div className="tabs">
        {([["maquinas", "Máquinas"], ["fixas", "Despesas fixas"], ["ocasioes", "Ocasiões"], ["clientes", "Clientes"]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => { setErr(""); setTab(k); }}>{l}</button>
        ))}
      </div>
      <ErrorBox message={err} />
      {tab === "maquinas" && <Machines setErr={setErr} />}
      {tab === "fixas" && <FixedCosts setErr={setErr} />}
      {tab === "ocasioes" && <Occasions setErr={setErr} />}
      {tab === "clientes" && <Customers setErr={setErr} />}
    </>
  );
}

interface MachineDraft {
  id?: number; name: string; type: string; notes: string; hourlyCost: string;
  purchasePrice: string; lifeYears: string; hoursPerMonth: string; powerWatts: string; maintenancePct: string; energyTariff: string;
}
// Valores iniciais sugeridos: confira a vida útil, as horas de uso e a tarifa da sua conta de luz.
const newMachine: MachineDraft = {
  name: "", type: "", notes: "", hourlyCost: "0", purchasePrice: "", lifeYears: "5", hoursPerMonth: "40",
  powerWatts: "", maintenancePct: "5", energyTariff: "0.90",
};
const opt = (v: string) => (v.trim() === "" ? null : num(v));

function Machines({ setErr }: { setErr: (m: string) => void }) {
  const { data, reload } = useLoad(() => get<Machine[]>("/machines"));
  const [edit, setEdit] = useState<MachineDraft | null>(null);

  function draftOf(m: Machine): MachineDraft {
    const s = (v: number | null, d = "") => (v === null ? d : String(v));
    return {
      id: m.id, name: m.name, type: m.type, notes: m.notes ?? "", hourlyCost: String(m.hourlyCost),
      purchasePrice: s(m.purchasePrice), lifeYears: s(m.lifeYears, "5"), hoursPerMonth: s(m.hoursPerMonth, "40"),
      powerWatts: s(m.powerWatts), maintenancePct: s(m.maintenancePct, "5"), energyTariff: s(m.energyTariff, "0.90"),
    };
  }

  const calc = edit && machineHourly({
    price: num(edit.purchasePrice), lifeYears: num(edit.lifeYears), hoursPerMonth: num(edit.hoursPerMonth),
    watts: num(edit.powerWatts), maintPct: num(edit.maintenancePct), tariff: num(edit.energyTariff),
  });

  async function save() {
    if (!edit) return;
    const body = {
      name: edit.name, type: edit.type || "Outra", hourlyCost: num(edit.hourlyCost), notes: edit.notes || null,
      purchasePrice: opt(edit.purchasePrice), lifeYears: opt(edit.lifeYears), hoursPerMonth: opt(edit.hoursPerMonth),
      powerWatts: opt(edit.powerWatts) === null ? null : Math.round(num(edit.powerWatts)),
      maintenancePct: opt(edit.maintenancePct), energyTariff: opt(edit.energyTariff),
    };
    try {
      if (edit.id) await put(`/machines/${edit.id}`, body); else await post("/machines", body);
      setEdit(null); await reload();
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <div className="card">
      <div className="head"><h2>Máquinas</h2><button className="primary" onClick={() => setEdit(newMachine)}>Nova máquina</button></div>
      <p className="muted">O custo por hora entra no custo dos produtos feitos nela (energia, desgaste, manutenção).</p>
      <table>
        <thead><tr><th>Nome</th><th>Tipo</th><th className="num">Custo/hora</th><th /></tr></thead>
        <tbody>
          {(data ?? []).map((m) => (
            <tr key={m.id}>
              <td>{m.name}{m.notes && <div className="muted">{m.notes}</div>}</td><td>{m.type}</td><td className="num">{brl(m.hourlyCost)}</td>
              <td className="num">
                <button className="sm" onClick={() => setEdit(draftOf(m))}>Editar</button>{" "}
                <button className="sm danger" onClick={() => confirmDelete(`"${m.name}"`, async () => { await del(`/machines/${m.id}`); await reload(); }, setErr)}>Excluir</button>
              </td>
            </tr>
          ))}
          {data && !data.length && <tr><td colSpan={4} className="muted">Nenhuma máquina cadastrada.</td></tr>}
        </tbody>
      </table>
      {edit && (
        <Modal title={edit.id ? "Editar máquina" : "Nova máquina"} onClose={() => setEdit(null)}>
          <div className="row">
            <Field label="Nome / modelo"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Tipo (corte, impressão, laser...)"><input value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })} /></Field>
          </div>
          <h2>Custo por hora</h2>
          <p className="muted">Soma a depreciação (preço ÷ vida útil em horas), a energia (potência × tarifa) e a manutenção (% do preço ao ano).</p>
          <div className="row">
            <Field label="Preço pago (R$)"><input value={edit.purchasePrice} onChange={(e) => setEdit({ ...edit, purchasePrice: e.target.value })} /></Field>
            <Field label="Vida útil (anos)"><input value={edit.lifeYears} onChange={(e) => setEdit({ ...edit, lifeYears: e.target.value })} /></Field>
            <Field label="Horas de uso por mês"><input value={edit.hoursPerMonth} onChange={(e) => setEdit({ ...edit, hoursPerMonth: e.target.value })} /></Field>
          </div>
          <div className="row">
            <Field label="Potência (watts)"><input value={edit.powerWatts} onChange={(e) => setEdit({ ...edit, powerWatts: e.target.value })} /></Field>
            <Field label="Tarifa de luz (R$/kWh)"><input value={edit.energyTariff} onChange={(e) => setEdit({ ...edit, energyTariff: e.target.value })} /></Field>
            <Field label="Manutenção (% do preço/ano)"><input value={edit.maintenancePct} onChange={(e) => setEdit({ ...edit, maintenancePct: e.target.value })} /></Field>
          </div>
          {calc && (
            <div className="card" style={{ background: "var(--fundo)" }}>
              Depreciação {brl(calc.depreciation)} · Energia {brl(calc.energy)} · Manutenção {brl(calc.maintenance)}<br />
              <b>Calculado: {brl(calc.total)} por hora</b>{" "}
              <button className="sm" onClick={() => setEdit({ ...edit, hourlyCost: calc.total.toFixed(2) })}>Usar este valor</button>
            </div>
          )}
          <div className="row">
            <Field label="Custo por hora usado nos produtos (R$)"><input value={edit.hourlyCost} onChange={(e) => setEdit({ ...edit, hourlyCost: e.target.value })} /></Field>
          </div>
          <Field label="Observações"><textarea rows={2} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
          <div className="actions"><button onClick={() => setEdit(null)}>Cancelar</button><button className="primary" onClick={save} disabled={!edit.name.trim()}>Salvar</button></div>
        </Modal>
      )}
    </div>
  );
}

function FixedCosts({ setErr }: { setErr: (m: string) => void }) {
  const { data, reload } = useLoad(() => get<CostConfig>("/cost-config"));
  const [hours, setHours] = useState<string | null>(null);
  const [margin, setMargin] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  async function run(action: () => Promise<unknown>) {
    setErr("");
    try { await action(); await reload(); } catch (e) { setErr((e as Error).message); }
  }

  const hoursVal = hours ?? String(data?.productiveHours ?? "");
  const marginVal = margin ?? String(data?.defaultMarginPct ?? "");
  const perHour = data && num(hoursVal) > 0 ? data.monthlyTotal / num(hoursVal) : 0;

  return (
    <div className="card">
      <h2>Despesas fixas do ateliê</h2>
      <p className="muted">
        Valores mensais que você paga mesmo sem vender. Somados e divididos pelas horas produtivas do mês, viram o custo fixo por hora,
        que entra no custo de cada produto pelo tempo que ele consome.
      </p>
      <table>
        <thead><tr><th>Despesa</th><th className="num">Valor por mês (R$)</th><th /></tr></thead>
        <tbody>
          {(data?.expenses ?? []).map((e) => (
            <tr key={e.id}>
              <td>{e.name}</td>
              <td className="num">
                <input key={e.amount} style={{ width: 120, textAlign: "right" }} defaultValue={String(e.amount)}
                  onBlur={(ev) => num(ev.target.value) !== e.amount && run(() => put(`/fixed-expenses/${e.id}`, { name: e.name, amount: num(ev.target.value) }))} />
              </td>
              <td className="num"><button className="sm danger" onClick={() => confirmDelete(`"${e.name}"`, () => run(() => del(`/fixed-expenses/${e.id}`)), setErr)}>Excluir</button></td>
            </tr>
          ))}
          <tr>
            <td><input placeholder="Nova despesa" value={newName} onChange={(e) => setNewName(e.target.value)} /></td>
            <td className="num"><button className="sm" disabled={!newName.trim()} onClick={() => run(async () => { await post("/fixed-expenses", { name: newName.trim(), amount: 0 }); setNewName(""); })}>Adicionar</button></td>
            <td />
          </tr>
        </tbody>
      </table>
      <div className="row" style={{ marginTop: 16 }}>
        <Field label="Horas produtivas por mês"><input value={hoursVal} onChange={(e) => setHours(e.target.value)} /></Field>
        <Field label="Margem padrão sobre o custo (%)"><input value={marginVal} onChange={(e) => setMargin(e.target.value)} /></Field>
      </div>
      <div className="card" style={{ background: "var(--fundo)" }}>
        Total por mês {brl(data?.monthlyTotal ?? 0)} ÷ {num(hoursVal) || 0} h = <b>{brl(perHour)} por hora produtiva</b>
      </div>
      <button className="primary" onClick={() => run(async () => {
        await put("/cost-config", { productiveHoursPerMonth: num(hoursVal), defaultMarginPct: num(marginVal) });
        setHours(null); setMargin(null);
      })}>Salvar horas e margem</button>
    </div>
  );
}

function Occasions({ setErr }: { setErr: (m: string) => void }) {
  const { data, reload } = useLoad(() => get<Occasion[]>("/occasions"));
  const [name, setName] = useState("");
  const [line, setLine] = useState<Line>("festas");
  async function add() {
    try { await post("/occasions", { name: name.trim(), line }); setName(""); await reload(); } catch (e) { setErr((e as Error).message); }
  }
  async function changeLine(id: number, value: Line) {
    try { await patch(`/occasions/${id}/line`, { line: value }); await reload(); } catch (e) { setErr((e as Error).message); }
  }
  return (
    <div className="card">
      <h2>Ocasiões</h2>
      <p className="muted">As ocasiões organizam o catálogo e os pedidos. Cada uma pertence a uma linha da vitrine.</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input placeholder="Nova ocasião" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && name.trim() && add()} />
        <select value={line} onChange={(e) => setLine(e.target.value as Line)}>
          {(Object.keys(LINE_LABEL) as Line[]).map((k) => <option key={k} value={k}>{LINE_LABEL[k]}</option>)}
        </select>
        <button className="primary" onClick={add} disabled={!name.trim()}>Adicionar</button>
      </div>
      <table>
        <thead><tr><th>Ocasião</th><th>Linha na vitrine</th><th /></tr></thead>
        <tbody>
          {(data ?? []).map((o) => (
            <tr key={o.id}>
              <td>{o.name}</td>
              <td>
                <select value={o.line} onChange={(e) => changeLine(o.id, e.target.value as Line)}>
                  {(Object.keys(LINE_LABEL) as Line[]).map((k) => <option key={k} value={k}>{LINE_LABEL[k]}</option>)}
                </select>
              </td>
              <td className="num"><a href="#" onClick={(e) => { e.preventDefault(); confirmDelete(`"${o.name}"`, async () => { await del(`/occasions/${o.id}`); await reload(); }, setErr); }}>Excluir</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Customers({ setErr }: { setErr: (m: string) => void }) {
  const { data, reload } = useLoad(() => get<Customer[]>("/customers"));
  const [edit, setEdit] = useState<{ id?: number; name: string; phone: string; email: string; notes: string } | null>(null);

  async function save() {
    if (!edit) return;
    const body = { name: edit.name, phone: edit.phone || null, email: edit.email || null, notes: edit.notes || null };
    try {
      if (edit.id) await put(`/customers/${edit.id}`, body); else await post("/customers", body);
      setEdit(null); await reload();
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <div className="card">
      <div className="head"><h2>Clientes</h2><button className="primary" onClick={() => setEdit({ name: "", phone: "", email: "", notes: "" })}>Novo cliente</button></div>
      <table>
        <thead><tr><th>Nome</th><th>Telefone</th><th>E-mail</th><th /></tr></thead>
        <tbody>
          {(data ?? []).map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td><td>{c.phone ?? "—"}</td><td>{c.email ?? "—"}</td>
              <td className="num">
                <button className="sm" onClick={() => setEdit({ id: c.id, name: c.name, phone: c.phone ?? "", email: c.email ?? "", notes: c.notes ?? "" })}>Editar</button>{" "}
                <button className="sm danger" onClick={() => confirmDelete(`"${c.name}"`, async () => { await del(`/customers/${c.id}`); await reload(); }, setErr)}>Excluir</button>
              </td>
            </tr>
          ))}
          {data && !data.length && <tr><td colSpan={4} className="muted">Nenhum cliente.</td></tr>}
        </tbody>
      </table>
      {edit && (
        <Modal title={edit.id ? "Editar cliente" : "Novo cliente"} onClose={() => setEdit(null)}>
          <div className="row">
            <Field label="Nome"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Telefone / WhatsApp"><input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="E-mail"><input value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
          </div>
          <Field label="Observações"><textarea rows={2} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
          <div className="actions"><button onClick={() => setEdit(null)}>Cancelar</button><button className="primary" onClick={save} disabled={!edit.name.trim()}>Salvar</button></div>
        </Modal>
      )}
    </div>
  );
}
