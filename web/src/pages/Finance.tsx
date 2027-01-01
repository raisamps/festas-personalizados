import { useState } from "react";
import { brl, del, fmtDate, get, num, post, today, type Transaction } from "../api";
import { ErrorBox, Field, Modal, PageHead, confirmDelete, useLoad } from "../ui";

interface Summary { months: { month: string; receitas: number; despesas: number }[]; totalIn: number; totalOut: number; balance: number; receivable: number }

export default function Finance() {
  const summary = useLoad(() => get<Summary>("/finance/summary"));
  const tx = useLoad(() => get<Transaction[]>("/transactions"));
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<{ type: "receita" | "despesa"; amount: string; category: string; description: string; date: string } | null>(null);

  async function save() {
    if (!edit) return;
    try {
      await post("/transactions", { ...edit, amount: num(edit.amount) });
      setEdit(null);
      await Promise.all([summary.reload(), tx.reload()]);
    } catch (e) { setErr((e as Error).message); }
  }

  const s = summary.data;
  const max = Math.max(1, ...(s?.months ?? []).flatMap((m) => [m.receitas, m.despesas]));

  return (
    <>
      <PageHead title="Financeiro">
        <button onClick={() => setEdit({ type: "despesa", amount: "", category: "Material", description: "", date: today() })} style={{ marginRight: 8 }}>Nova despesa</button>
        <button className="primary" onClick={() => setEdit({ type: "receita", amount: "", category: "Outros", description: "", date: today() })}>Nova receita</button>
      </PageHead>
      <ErrorBox message={summary.error || tx.error || err} />
      {s && (
        <div className="grid">
          <div className="stat"><span className="muted">Receitas (12 meses)</span><b className="pos">{brl(s.totalIn)}</b></div>
          <div className="stat"><span className="muted">Despesas (12 meses)</span><b className="neg">{brl(s.totalOut)}</b></div>
          <div className="stat"><span className="muted">Saldo</span><b className={s.balance >= 0 ? "pos" : "neg"}>{brl(s.balance)}</b></div>
          <div className="stat"><span className="muted">A receber (pedidos)</span><b>{brl(s.receivable)}</b></div>
        </div>
      )}
      {s && s.months.length > 0 && (
        <div className="card">
          <h2>Por mês</h2>
          {s.months.map((m) => (
            <div key={m.month} style={{ display: "grid", gridTemplateColumns: "70px 1fr 200px", gap: 8, alignItems: "center", marginBottom: 6 }}>
              <span className="muted">{m.month.split("-").reverse().join("/")}</span>
              <div>
                <div style={{ height: 8, background: "var(--ok)", width: `${(m.receitas / max) * 100}%`, borderRadius: 4, marginBottom: 2 }} />
                <div style={{ height: 8, background: "var(--alerta)", width: `${(m.despesas / max) * 100}%`, borderRadius: 4 }} />
              </div>
              <span className="muted">{brl(m.receitas)} / {brl(m.despesas)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <h2>Lançamentos</h2>
        <table>
          <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th className="num">Valor</th><th /></tr></thead>
          <tbody>
            {(tx.data ?? []).map((t) => (
              <tr key={t.id}>
                <td>{fmtDate(t.date)}</td><td>{t.description}{t.orderId && <span className="muted"> · pedido #{t.orderId}</span>}</td><td>{t.category}</td>
                <td className={`num ${t.type === "receita" ? "pos" : "neg"}`}>{t.type === "receita" ? "+" : "−"} {brl(t.amount)}</td>
                <td className="num"><button className="sm danger" onClick={() => confirmDelete("este lançamento", async () => { await del(`/transactions/${t.id}`); await Promise.all([summary.reload(), tx.reload()]); }, setErr)}>Excluir</button></td>
              </tr>
            ))}
            {tx.data && !tx.data.length && <tr><td colSpan={5} className="muted">Nenhum lançamento. Pagamentos de pedidos aparecem aqui automaticamente.</td></tr>}
          </tbody>
        </table>
      </div>

      {edit && (
        <Modal title={edit.type === "receita" ? "Nova receita" : "Nova despesa"} onClose={() => setEdit(null)}>
          <div className="row">
            <Field label="Descrição"><input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} autoFocus /></Field>
            <Field label="Categoria"><input value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} /></Field>
          </div>
          <div className="row">
            <Field label="Valor (R$)"><input value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></Field>
            <Field label="Data"><input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></Field>
          </div>
          <div className="actions"><button onClick={() => setEdit(null)}>Cancelar</button><button className="primary" onClick={save} disabled={!edit.description.trim() || num(edit.amount) <= 0}>Salvar</button></div>
        </Modal>
      )}
    </>
  );
}
