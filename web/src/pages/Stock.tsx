import { useState } from "react";
import { del, get, num, post, put, type Supply } from "../api";
import { ErrorBox, Field, Modal, PageHead, confirmDelete, useLoad } from "../ui";
import { brlUnit } from "../api";

type Draft = { id?: number; name: string; category: string; unit: string; minQty: string; unitCost: string; supplier: string; initialQty: string };
const empty: Draft = { name: "", category: "Papel", unit: "un", minQty: "0", unitCost: "0", supplier: "", initialQty: "0" };

export default function Stock() {
  const { data, error, reload } = useLoad(() => get<Supply[]>("/supplies"));
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [move, setMove] = useState<{ s: Supply; qty: string; cost: string; reason: string } | null>(null);
  const [onlyLow, setOnlyLow] = useState(false);

  const rows = (data ?? []).filter((s) => !onlyLow || s.stockQty <= s.minQty);

  async function save() {
    if (!edit) return;
    setErr("");
    const body = {
      name: edit.name, category: edit.category, unit: edit.unit, minQty: num(edit.minQty),
      unitCost: num(edit.unitCost), supplier: edit.supplier || null, initialQty: num(edit.initialQty),
    };
    try {
      if (edit.id) await put(`/supplies/${edit.id}`, body);
      else await post("/supplies", body);
      setEdit(null);
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function saveMove() {
    if (!move) return;
    setErr("");
    try {
      await post(`/supplies/${move.s.id}/movements`, {
        quantity: num(move.qty), reason: move.reason || "Ajuste",
        ...(move.cost ? { unitCost: num(move.cost) } : {}),
      });
      setMove(null);
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <>
      <PageHead title="Estoque">
        <button onClick={() => setOnlyLow(!onlyLow)} style={{ marginRight: 8 }}>{onlyLow ? "Ver todos" : "Só em falta"}</button>
        <button className="primary" onClick={() => { setErr(""); setEdit(empty); }}>Novo insumo</button>
      </PageHead>
      <ErrorBox message={error || err} />
      <div className="card">
        <table>
          <thead><tr><th>Insumo</th><th>Categoria</th><th className="num">Em estoque</th><th className="num">Mínimo</th><th className="num">Custo unit.</th><th /></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>{s.name}{s.supplier && <div className="muted">{s.supplier}</div>}</td>
                <td>{s.category}</td>
                <td className="num">{s.stockQty} {s.unit} {s.stockQty <= s.minQty && <span className="badge low">baixo</span>}</td>
                <td className="num">{s.minQty}</td>
                <td className="num">{brlUnit(s.unitCost)}</td>
                <td className="num">
                  <button className="sm" onClick={() => { setErr(""); setMove({ s, qty: "", cost: "", reason: "Compra" }); }}>Entrada/ajuste</button>{" "}
                  <button className="sm" onClick={() => { setErr(""); setEdit({ id: s.id, name: s.name, category: s.category, unit: s.unit, minQty: String(s.minQty), unitCost: String(s.unitCost), supplier: s.supplier ?? "", initialQty: "0" }); }}>Editar</button>{" "}
                  <button className="sm danger" onClick={() => confirmDelete(`"${s.name}"`, async () => { await del(`/supplies/${s.id}`); await reload(); }, setErr)}>Excluir</button>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="muted">Nenhum insumo.</td></tr>}
          </tbody>
        </table>
      </div>

      {edit && (
        <Modal title={edit.id ? "Editar insumo" : "Novo insumo"} onClose={() => setEdit(null)}>
          <ErrorBox message={err} />
          <div className="row">
            <Field label="Nome"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Categoria"><input value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} /></Field>
          </div>
          <div className="row">
            <Field label="Unidade (un, folha, m, ml...)"><input value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} /></Field>
            <Field label="Custo por unidade (R$)"><input value={edit.unitCost} onChange={(e) => setEdit({ ...edit, unitCost: e.target.value })} /></Field>
            <Field label="Estoque mínimo"><input value={edit.minQty} onChange={(e) => setEdit({ ...edit, minQty: e.target.value })} /></Field>
          </div>
          <div className="row">
            <Field label="Fornecedor"><input value={edit.supplier} onChange={(e) => setEdit({ ...edit, supplier: e.target.value })} /></Field>
            {!edit.id && <Field label="Estoque inicial"><input value={edit.initialQty} onChange={(e) => setEdit({ ...edit, initialQty: e.target.value })} /></Field>}
          </div>
          <div className="actions"><button onClick={() => setEdit(null)}>Cancelar</button><button className="primary" onClick={save} disabled={!edit.name.trim()}>Salvar</button></div>
        </Modal>
      )}

      {move && (
        <Modal title={`Movimentar: ${move.s.name}`} onClose={() => setMove(null)}>
          <ErrorBox message={err} />
          <p className="muted">Use valor positivo para entrada e negativo para saída/perda. Atual: {move.s.stockQty} {move.s.unit}.</p>
          <div className="row">
            <Field label="Quantidade"><input value={move.qty} onChange={(e) => setMove({ ...move, qty: e.target.value })} autoFocus /></Field>
            <Field label="Motivo"><input value={move.reason} onChange={(e) => setMove({ ...move, reason: e.target.value })} /></Field>
            <Field label="Novo custo unit. (opcional)"><input value={move.cost} onChange={(e) => setMove({ ...move, cost: e.target.value })} /></Field>
          </div>
          <div className="actions"><button onClick={() => setMove(null)}>Cancelar</button><button className="primary" onClick={saveMove} disabled={!num(move.qty)}>Registrar</button></div>
        </Modal>
      )}
    </>
  );
}
