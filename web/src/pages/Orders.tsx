import { useState } from "react";
import {
  STATUSES, STATUS_LABEL, brl, del, fmtDate, get, num, patch, post, put, today,
  type Customer, type Occasion, type OrderDetail, type OrderRow, type Product,
} from "../api";
import { ErrorBox, Field, Modal, PageHead, confirmDelete, useLoad } from "../ui";

interface ItemDraft { productId: string; description: string; quantity: string; unitPrice: string }
interface Draft {
  id?: number; customerId: string; occasionId: string; eventDate: string; dueDate: string; discount: string; notes: string; items: ItemDraft[];
}
const empty: Draft = { customerId: "", occasionId: "", eventDate: "", dueDate: "", discount: "0", notes: "", items: [{ productId: "", description: "", quantity: "1", unitPrice: "0" }] };

export default function Orders() {
  const [status, setStatus] = useState("");
  const orders = useLoad(() => get<OrderRow[]>(`/orders${status ? `?status=${status}` : ""}`), [status]);
  const customers = useLoad(() => get<Customer[]>("/customers"));
  const occasions = useLoad(() => get<Occasion[]>("/occasions"));
  const products = useLoad(() => get<Product[]>("/products"));
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [pay, setPay] = useState<{ amount: string; date: string; description: string } | null>(null);
  const [warn, setWarn] = useState("");

  const prods = (products.data ?? []).filter((p) => p.active);

  async function openDetail(id: number) {
    setErr(""); setWarn("");
    setDetail(await get<OrderDetail>(`/orders/${id}`));
  }

  async function openEdit(o: OrderDetail) {
    setErr("");
    setDetail(null);
    setEdit({
      id: o.id, customerId: String(o.customerId), occasionId: o.occasionId ? String(o.occasionId) : "",
      eventDate: o.eventDate ?? "", dueDate: o.dueDate ?? "", discount: String(o.discount), notes: o.notes ?? "",
      items: o.items.map((i) => ({ productId: i.productId ? String(i.productId) : "", description: i.description, quantity: String(i.quantity), unitPrice: String(i.unitPrice) })),
    });
  }

  function setItem(i: number, patchItem: Partial<ItemDraft>) {
    if (!edit) return;
    setEdit({ ...edit, items: edit.items.map((x, j) => (j === i ? { ...x, ...patchItem } : x)) });
  }

  function pickProduct(i: number, productId: string) {
    const p = prods.find((x) => x.id === Number(productId));
    setItem(i, p ? { productId, description: p.name, unitPrice: String(p.price) } : { productId: "" });
  }

  async function save() {
    if (!edit) return;
    setErr("");
    const body = {
      customerId: Number(edit.customerId), occasionId: edit.occasionId ? Number(edit.occasionId) : null,
      eventDate: edit.eventDate || null, dueDate: edit.dueDate || null, discount: num(edit.discount), notes: edit.notes || null,
      items: edit.items.filter((i) => i.description.trim()).map((i) => ({
        productId: i.productId ? Number(i.productId) : null, description: i.description,
        quantity: Math.max(1, Math.round(num(i.quantity))), unitPrice: num(i.unitPrice),
      })),
    };
    try {
      const r = edit.id ? await put<{ id: number }>(`/orders/${edit.id}`, body) : await post<{ id: number }>("/orders", body);
      setEdit(null);
      await orders.reload();
      await openDetail(r.id);
    } catch (e) { setErr((e as Error).message); }
  }

  async function changeStatus(o: OrderDetail, next: string) {
    setErr(""); setWarn("");
    try {
      const r = await patch<{ shortages: { name: string; missing: number }[] }>(`/orders/${o.id}/status`, { status: next });
      if (r.shortages.length) setWarn(`Estoque insuficiente (ficou negativo): ${r.shortages.map((s) => `${s.name} (faltam ${s.missing})`).join(", ")}. Registre a compra no Estoque.`);
      const fresh = await get<OrderDetail>(`/orders/${o.id}`);
      setDetail(fresh);
      await orders.reload();
    } catch (e) { setErr((e as Error).message); }
  }

  async function addPayment() {
    if (!detail || !pay) return;
    try {
      await post(`/orders/${detail.id}/payments`, { amount: num(pay.amount), date: pay.date, description: pay.description || "Pagamento" });
      setPay(null);
      setDetail(await get<OrderDetail>(`/orders/${detail.id}`));
      await orders.reload();
    } catch (e) { setErr((e as Error).message); }
  }

  const draftTotal = edit ? edit.items.reduce((s, i) => s + num(i.quantity) * num(i.unitPrice), 0) - num(edit.discount) : 0;

  return (
    <>
      <PageHead title="Pedidos">
        <select style={{ width: 170, marginRight: 8 }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Todos os status</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <button className="primary" onClick={() => { setErr(""); setEdit(empty); }}>Novo pedido</button>
      </PageHead>
      <ErrorBox message={orders.error || (detail || edit ? "" : err)} />
      <div className="card">
        <table>
          <thead><tr><th>#</th><th>Cliente</th><th>Ocasião</th><th>Festa</th><th>Entrega</th><th>Status</th><th className="num">Total</th><th className="num">Saldo</th></tr></thead>
          <tbody>
            {(orders.data ?? []).map((o) => (
              <tr key={o.id} className="click" onClick={() => openDetail(o.id)}>
                <td>{o.id}</td><td>{o.customerName}</td><td>{o.occasionName ?? "—"}</td><td>{fmtDate(o.eventDate)}</td><td>{fmtDate(o.dueDate)}</td>
                <td><span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span></td>
                <td className="num">{brl(o.total)}</td><td className={`num ${o.balance > 0 ? "neg" : "pos"}`}>{brl(o.balance)}</td>
              </tr>
            ))}
            {orders.data && !orders.data.length && <tr><td colSpan={8} className="muted">Nenhum pedido.</td></tr>}
          </tbody>
        </table>
      </div>

      {edit && (
        <Modal title={edit.id ? `Editar pedido #${edit.id}` : "Novo pedido"} onClose={() => setEdit(null)}>
          <ErrorBox message={err} />
          <div className="row">
            <Field label="Cliente">
              <select value={edit.customerId} onChange={(e) => setEdit({ ...edit, customerId: e.target.value })}>
                <option value="">Selecione</option>{(customers.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Ocasião">
              <select value={edit.occasionId} onChange={(e) => setEdit({ ...edit, occasionId: e.target.value })}>
                <option value="">—</option>{(occasions.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="row">
            <Field label="Data da festa"><input type="date" value={edit.eventDate} onChange={(e) => setEdit({ ...edit, eventDate: e.target.value })} /></Field>
            <Field label="Entrega prometida"><input type="date" value={edit.dueDate} onChange={(e) => setEdit({ ...edit, dueDate: e.target.value })} /></Field>
            <Field label="Desconto (R$)"><input value={edit.discount} onChange={(e) => setEdit({ ...edit, discount: e.target.value })} /></Field>
          </div>
          <h2>Itens</h2>
          {edit.items.map((it, i) => (
            <div key={i} className="row" style={{ gridTemplateColumns: "1.3fr 1.6fr .6fr .8fr auto", alignItems: "end" }}>
              <Field label="Produto">
                <select value={it.productId} onChange={(e) => pickProduct(i, e.target.value)}>
                  <option value="">Avulso</option>{prods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
              <Field label="Descrição"><input value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} /></Field>
              <Field label="Qtd"><input value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} /></Field>
              <Field label="Preço unit."><input value={it.unitPrice} onChange={(e) => setItem(i, { unitPrice: e.target.value })} /></Field>
              <button className="sm danger" disabled={edit.items.length === 1} onClick={() => setEdit({ ...edit, items: edit.items.filter((_, j) => j !== i) })}>×</button>
            </div>
          ))}
          <button className="sm" onClick={() => setEdit({ ...edit, items: [...edit.items, { productId: "", description: "", quantity: "1", unitPrice: "0" }] })}>+ Item</button>
          <div style={{ marginTop: 12 }}><Field label="Observações (personalização, nomes, cores...)"><textarea rows={3} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field></div>
          <p><b>Total: {brl(draftTotal)}</b></p>
          <div className="actions"><button onClick={() => setEdit(null)}>Cancelar</button><button className="primary" onClick={save} disabled={!edit.customerId || !edit.items.some((i) => i.description.trim())}>Salvar</button></div>
        </Modal>
      )}

      {detail && (
        <Modal title={`Pedido #${detail.id} · ${detail.customer.name}`} onClose={() => setDetail(null)}>
          <ErrorBox message={err} />
          {warn && <div className="warn">{warn}</div>}
          <p>
            <span className={`badge ${detail.status}`}>{STATUS_LABEL[detail.status]}</span>{" "}
            <span className="muted">Festa {fmtDate(detail.eventDate)} · Entrega {fmtDate(detail.dueDate)}{detail.customer.phone && ` · ${detail.customer.phone}`}</span>
          </p>
          <div className="tabs">
            {STATUSES.filter((s) => s !== detail.status).map((s) => <button key={s} className="sm" onClick={() => changeStatus(detail, s)}>→ {STATUS_LABEL[s]}</button>)}
          </div>
          <table>
            <thead><tr><th>Item</th><th className="num">Qtd</th><th className="num">Unit.</th><th className="num">Subtotal</th></tr></thead>
            <tbody>{detail.items.map((i) => <tr key={i.id}><td>{i.description}</td><td className="num">{i.quantity}</td><td className="num">{brl(i.unitPrice)}</td><td className="num">{brl(i.quantity * i.unitPrice)}</td></tr>)}</tbody>
          </table>
          {detail.notes && <p className="muted">Obs.: {detail.notes}</p>}
          <p>
            Desconto {brl(detail.discount)} · <b>Total {brl(detail.total)}</b> · Pago {brl(detail.paid)} · <b className={detail.balance > 0 ? "neg" : "pos"}>Saldo {brl(detail.balance)}</b><br />
            <span className="muted">Custo {brl(detail.cost)} · Margem {brl(detail.margin)}</span>
          </p>
          {detail.payments.length > 0 && <p className="muted">Pagamentos: {detail.payments.map((p) => `${fmtDate(p.date)} ${brl(p.amount)} (${p.description})`).join(" · ")}</p>}
          {pay ? (
            <div className="row" style={{ gridTemplateColumns: "1fr 1fr 1.4fr auto", alignItems: "end" }}>
              <Field label="Valor"><input value={pay.amount} autoFocus onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
              <Field label="Data"><input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></Field>
              <Field label="Descrição"><input value={pay.description} onChange={(e) => setPay({ ...pay, description: e.target.value })} /></Field>
              <button className="primary" onClick={addPayment} disabled={num(pay.amount) <= 0}>Registrar</button>
            </div>
          ) : (
            <button className="sm" onClick={() => setPay({ amount: String(Math.max(detail.balance, 0)), date: today(), description: detail.paid ? "Pagamento" : "Sinal" })}>+ Registrar pagamento</button>
          )}
          <div className="actions">
            <button className="danger" onClick={() => confirmDelete(`o pedido #${detail.id}`, async () => { await del(`/orders/${detail.id}`); setDetail(null); await orders.reload(); }, setErr)}>Excluir</button>
            <button onClick={() => openEdit(detail)} disabled={detail.stockDeducted} title={detail.stockDeducted ? "Estoque já baixado: volte para Aprovado para editar" : ""}>Editar</button>
            <button className="primary" onClick={() => setDetail(null)}>Fechar</button>
          </div>
        </Modal>
      )}
    </>
  );
}
