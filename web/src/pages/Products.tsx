import { useState } from "react";
import { brl, brlUnit, del, get, num, post, put, uploadImage, type CostConfig, type Machine, type Occasion, type Product, type RecipeLine, type Supply } from "../api";
import { ErrorBox, Field, Modal, PageHead, confirmDelete, useLoad } from "../ui";

interface Draft {
  id?: number; name: string; description: string; occasionId: string; machineId: string; price: string;
  laborMinutes: string; laborHourlyRate: string; marginPct: string; incompleteRecipe: boolean; photoUrl: string; active: boolean;
  recipe: { supplyId: string; quantity: string }[];
}
const empty: Draft = { name: "", description: "", occasionId: "", machineId: "", price: "0", laborMinutes: "0", laborHourlyRate: "0", marginPct: "", incompleteRecipe: false, photoUrl: "", active: true, recipe: [] };

export default function Products() {
  const products = useLoad(() => get<Product[]>("/products"));
  const supplies = useLoad(() => get<Supply[]>("/supplies"));
  const machines = useLoad(() => get<Machine[]>("/machines"));
  const occasions = useLoad(() => get<Occasion[]>("/occasions"));
  const config = useLoad(() => get<CostConfig>("/cost-config"));
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);

  const sup = supplies.data ?? [];
  const mach = machines.data ?? [];
  const fixedPerHour = config.data?.perHour ?? 0;
  const defaultMargin = config.data?.defaultMarginPct ?? 100;

  // Custo ao vivo no formulário (mesma fórmula da API).
  function liveCost(d: Draft) {
    const s = d.recipe.reduce((sum, r) => sum + num(r.quantity) * (sup.find((x) => x.id === Number(r.supplyId))?.unitCost ?? 0), 0);
    const h = num(d.laborMinutes) / 60;
    const m = (mach.find((x) => x.id === Number(d.machineId))?.hourlyCost ?? 0) * h;
    const l = num(d.laborHourlyRate) * h;
    const f = fixedPerHour * h;
    const total = s + m + l + f;
    const margin = d.marginPct.trim() === "" ? defaultMargin : num(d.marginPct);
    return { s, m, l, f, total, margin, suggested: total * (1 + margin / 100) };
  }

  async function open(p?: Product) {
    setErr("");
    if (!p) return setEdit(empty);
    const full = await get<Product & { recipe: RecipeLine[] }>(`/products/${p.id}`);
    setEdit({
      id: p.id, name: p.name, description: p.description ?? "", occasionId: p.occasionId ? String(p.occasionId) : "",
      machineId: p.machineId ? String(p.machineId) : "", price: String(p.price), laborMinutes: String(p.laborMinutes),
      laborHourlyRate: String(p.laborHourlyRate), marginPct: p.marginPct === null ? "" : String(p.marginPct),
      incompleteRecipe: p.incompleteRecipe, photoUrl: p.photoUrl ?? "", active: p.active,
      recipe: full.recipe.map((r) => ({ supplyId: String(r.supplyId), quantity: String(r.quantity) })),
    });
  }

  async function duplicate(p: Product) {
    setErr("");
    try {
      const { id } = await post<{ id: number }>(`/products/${p.id}/duplicate`);
      await products.reload();
      const copy = await get<Product>(`/products/${id}`);
      await open(copy);
    } catch (e) { setErr((e as Error).message); }
  }

  async function save() {
    if (!edit) return;
    setErr("");
    const body = {
      name: edit.name, description: edit.description || null,
      occasionId: edit.occasionId ? Number(edit.occasionId) : null, machineId: edit.machineId ? Number(edit.machineId) : null,
      price: num(edit.price), laborMinutes: Math.round(num(edit.laborMinutes)), laborHourlyRate: num(edit.laborHourlyRate),
      marginPct: edit.marginPct.trim() === "" ? null : num(edit.marginPct), incompleteRecipe: edit.incompleteRecipe,
      photoUrl: edit.photoUrl || null, active: edit.active,
      recipe: edit.recipe.filter((r) => r.supplyId && num(r.quantity) > 0).map((r) => ({ supplyId: Number(r.supplyId), quantity: num(r.quantity) })),
    };
    try {
      if (edit.id) await put(`/products/${edit.id}`, body); else await post("/products", body);
      setEdit(null);
      await products.reload();
    } catch (e) { setErr((e as Error).message); }
  }

  const q = search.trim().toLowerCase();
  const rows = (products.data ?? []).filter((p) =>
    (!filter || String(p.occasionId) === filter) && (!q || p.name.toLowerCase().includes(q)) && (!onlyIncomplete || p.incompleteRecipe));
  const incompleteCount = (products.data ?? []).filter((p) => p.incompleteRecipe).length;
  const occName = (id: number | null) => occasions.data?.find((o) => o.id === id)?.name ?? "—";
  const cost = edit ? liveCost(edit) : null;
  const margin = edit && cost ? num(edit.price) - cost.total : 0;

  return (
    <>
      <PageHead title="Produtos e ficha técnica">
        <input style={{ width: 200, marginRight: 8 }} placeholder="Buscar produto" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select style={{ width: 180, marginRight: 8 }} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Todas as ocasiões</option>
          {(occasions.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <button className="primary" onClick={() => open()}>Novo produto</button>
      </PageHead>
      <ErrorBox message={products.error || err} />
      {config.data && config.data.monthlyTotal === 0 && (
        <div className="card">
          As despesas fixas ainda estão zeradas, então o custo dos produtos não inclui aluguel, luz etc. Preencha em <b>Cadastros › Despesas fixas</b>.
        </div>
      )}
      {incompleteCount > 0 && (
        <p className="muted">
          <label><input type="checkbox" style={{ width: "auto" }} checked={onlyIncomplete} onChange={(e) => setOnlyIncomplete(e.target.checked)} /> Mostrar só as {incompleteCount} fichas incompletas (vieram da planilha com custo que parece errado)</label>
        </p>
      )}
      <div className="card">
        <table>
          <thead><tr><th>Produto</th><th>Ocasião</th><th className="num">Custo</th><th className="num">Sugerido</th><th className="num">Preço</th><th className="num">Margem</th><th /></tr></thead>
          <tbody>
            {rows.map((p) => {
              const m = p.price - (p.cost?.total ?? 0);
              return (
                <tr key={p.id}>
                  <td>
                    {p.photoUrl && <img src={p.photoUrl} alt="" style={{ height: 28, width: 28, objectFit: "cover", borderRadius: 6, verticalAlign: "middle", marginRight: 8 }} />}
                    {p.name} {!p.active && <span className="badge cancelado">inativo</span>} {p.incompleteRecipe && <span className="badge low">ficha incompleta</span>}
                  </td>
                  <td>{occName(p.occasionId)}</td>
                  <td className="num">{brl(p.cost?.total ?? 0)}</td>
                  <td className="num">{brl(p.cost?.suggestedPrice ?? 0)}</td>
                  <td className="num">{brl(p.price)}</td>
                  <td className={`num ${p.price === 0 ? "muted" : m >= 0 ? "pos" : "neg"}`}>{p.price === 0 ? "—" : brl(m)}</td>
                  <td className="num">
                    <button className="sm" onClick={() => open(p)}>Ficha</button>{" "}
                    <button className="sm" onClick={() => duplicate(p)}>Duplicar</button>{" "}
                    <button className="sm danger" onClick={() => confirmDelete(`"${p.name}"`, async () => { await del(`/products/${p.id}`); await products.reload(); }, setErr)}>Excluir</button>
                  </td>
                </tr>
              );
            })}
            {products.data && !rows.length && <tr><td colSpan={7} className="muted">Nenhum produto.</td></tr>}
          </tbody>
        </table>
      </div>

      {edit && cost && (
        <Modal title={edit.id ? "Editar produto" : "Novo produto"} onClose={() => setEdit(null)}>
          <ErrorBox message={err} />
          <div className="row">
            <Field label="Nome"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Ocasião">
              <select value={edit.occasionId} onChange={(e) => setEdit({ ...edit, occasionId: e.target.value })}>
                <option value="">—</option>{(occasions.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Descrição"><textarea rows={2} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
          <div className="row" style={{ marginTop: 12 }}>
            <Field label="Preço de venda (R$)">
              <input value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} />
              <button className="sm" style={{ marginTop: 6 }} onClick={() => setEdit({ ...edit, price: cost.suggested.toFixed(2) })}>Usar sugerido ({brl(cost.suggested)})</button>
            </Field>
            <Field label="Margem sobre o custo (%)">
              <input placeholder={`padrão: ${defaultMargin}`} value={edit.marginPct} onChange={(e) => setEdit({ ...edit, marginPct: e.target.value })} />
            </Field>
            <Field label="Foto do produto (JPG, PNG ou WEBP, até 10 MB)">
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setErr("");
                try { const r = await uploadImage(file); setEdit((d) => (d ? { ...d, photoUrl: r.url } : d)); }
                catch (error) { setErr((error as Error).message); }
              }} />
              {edit.photoUrl && (
                <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}>
                  <img src={edit.photoUrl} alt="" style={{ height: 72, borderRadius: 8, border: "1px solid var(--borda)" }} />
                  <button className="sm" onClick={() => setEdit({ ...edit, photoUrl: "" })}>Remover</button>
                </div>
              )}
            </Field>
          </div>

          <h2>Ficha técnica (por unidade)</h2>
          {edit.incompleteRecipe && (
            <p className="muted">Esta ficha veio da planilha com custo que parece incompleto. Confira os itens e desmarque o aviso abaixo quando estiver certa.</p>
          )}
          {edit.recipe.map((r, i) => {
            const s = sup.find((x) => x.id === Number(r.supplyId));
            const lineCost = s ? num(r.quantity) * s.unitCost : 0;
            return (
              <div key={i} className="row" style={{ gridTemplateColumns: "2fr 1fr 1fr auto", alignItems: "end" }}>
                <Field label="Insumo">
                  <select value={r.supplyId} onChange={(e) => setEdit({ ...edit, recipe: edit.recipe.map((x, j) => (j === i ? { ...x, supplyId: e.target.value } : x)) })}>
                    <option value="">Selecione</option>{sup.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}
                  </select>
                </Field>
                <Field label={`Quantidade${s ? ` (${s.unit})` : ""}`}><input value={r.quantity} onChange={(e) => setEdit({ ...edit, recipe: edit.recipe.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)) })} /></Field>
                <Field label="Custo do item"><div style={{ padding: "8px 0" }}>{s ? `${brl(lineCost)} (${brlUnit(s.unitCost)}/${s.unit})` : "—"}</div></Field>
                <button className="sm danger" onClick={() => setEdit({ ...edit, recipe: edit.recipe.filter((_, j) => j !== i) })}>×</button>
              </div>
            );
          })}
          <button className="sm" onClick={() => setEdit({ ...edit, recipe: [...edit.recipe, { supplyId: "", quantity: "1" }] })}>+ Insumo</button>

          <div className="row" style={{ marginTop: 16 }}>
            <Field label="Máquina usada">
              <select value={edit.machineId} onChange={(e) => setEdit({ ...edit, machineId: e.target.value })}>
                <option value="">Nenhuma</option>{mach.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <Field label="Tempo por unidade (min)"><input value={edit.laborMinutes} onChange={(e) => setEdit({ ...edit, laborMinutes: e.target.value })} /></Field>
            <Field label="Valor da sua hora (R$)"><input value={edit.laborHourlyRate} onChange={(e) => setEdit({ ...edit, laborHourlyRate: e.target.value })} /></Field>
          </div>

          <div className="card" style={{ background: "var(--fundo)", marginBottom: 0 }}>
            Insumos {brl(cost.s)} · Máquina {brl(cost.m)} · Mão de obra {brl(cost.l)} · Custos fixos {brl(cost.f)}<br />
            <b>Custo {brl(cost.total)}</b> · Sugerido ({cost.margin}%) <b>{brl(cost.suggested)}</b><br />
            Preço {brl(num(edit.price))} · <b className={margin >= 0 ? "pos" : "neg"}>Margem {brl(margin)}</b>
            {num(edit.price) > 0 && <> ({Math.round((margin / num(edit.price)) * 100)}%)</>}
          </div>
          <label style={{ marginTop: 10 }}><input type="checkbox" style={{ width: "auto" }} checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Ativo no catálogo</label>
          <label><input type="checkbox" style={{ width: "auto" }} checked={edit.incompleteRecipe} onChange={(e) => setEdit({ ...edit, incompleteRecipe: e.target.checked })} /> Ficha incompleta (precisa de revisão)</label>
          <div className="actions"><button onClick={() => setEdit(null)}>Cancelar</button><button className="primary" onClick={save} disabled={!edit.name.trim()}>Salvar</button></div>
        </Modal>
      )}
    </>
  );
}
