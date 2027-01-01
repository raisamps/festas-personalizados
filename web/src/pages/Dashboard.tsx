import { Link } from "react-router-dom";
import { STATUS_LABEL, brl, fmtDate, get, type Supply } from "../api";
import { ErrorBox, PageHead, useLoad } from "../ui";

interface Dash {
  ordersByStatus: Record<string, number>;
  lowStock: Supply[];
  upcoming: { id: number; dueDate: string | null; eventDate: string | null; status: string; customer: string }[];
  quotes: { count: number; total: number };
  lateOrders: number;
  month: { salesCount: number; sales: number; estimatedProfit: number; marginPct: number; received: number; expenses: number; cashBalance: number };
  averageTicket: number;
  topProducts: { name: string; qty: number; total: number }[];
}
interface Summary { totalIn: number; totalOut: number; balance: number; receivable: number }
interface Ev { kind: string; id: number; date: string; title: string; startTime?: string | null; done?: boolean }

const iso = (d: Date) => d.toLocaleDateString("sv-SE");

function Stat({ label, value, tone, hint }: { label: string; value: string | number; tone?: "pos" | "neg"; hint?: string }) {
  return (
    <div className="stat">
      <span className="muted">{label}</span>
      <b className={tone}>{value}</b>
      {hint && <span className="muted">{hint}</span>}
    </div>
  );
}

export default function Dashboard() {
  const dash = useLoad(() => get<Dash>("/dashboard"));
  const fin = useLoad(() => get<Summary>("/finance/summary"));
  const week = useLoad(() => {
    const from = new Date();
    return get<Ev[]>(`/calendar?from=${iso(from)}&to=${iso(new Date(from.getTime() + 6 * 86_400_000))}`);
  });
  const d = dash.data;
  const m = d?.month;
  const open = ["aprovado", "producao", "pronto"];
  const inProgress = d ? open.reduce((s, k) => s + (d.ordersByStatus[k] ?? 0), 0) : 0;

  return (
    <>
      <PageHead title="Início" />
      <ErrorBox message={dash.error || fin.error || week.error} />
      {d && m && (
        <>
          <h2>Este mês</h2>
          <div className="grid">
            <Stat label="Vendas fechadas" value={brl(m.sales)} hint={`${m.salesCount} pedido(s)`} />
            <Stat label="Lucro estimado" value={brl(m.estimatedProfit)} tone={m.estimatedProfit >= 0 ? "pos" : "neg"} hint={`margem de ${m.marginPct.toLocaleString("pt-BR")}%`} />
            <Stat label="Recebido" value={brl(m.received)} />
            <Stat label="Despesas" value={brl(m.expenses)} />
            <Stat label="Saldo do caixa" value={brl(m.cashBalance)} tone={m.cashBalance >= 0 ? "pos" : "neg"} />
            <Stat label="Ticket médio" value={brl(d.averageTicket)} hint="por pedido fechado" />
          </div>

          <h2>Operação</h2>
          <div className="grid">
            <Stat label="Orçamentos abertos" value={d.quotes.count} hint={brl(d.quotes.total)} />
            <Stat label="Pedidos em andamento" value={inProgress} hint={`${d.ordersByStatus["aprovado"] ?? 0} aprovados · ${d.ordersByStatus["producao"] ?? 0} em produção · ${d.ordersByStatus["pronto"] ?? 0} prontos`} />
            <Stat label="Entregas atrasadas" value={d.lateOrders} tone={d.lateOrders ? "neg" : undefined} />
            {fin.data && <Stat label="A receber" value={brl(fin.data.receivable)} />}
            {fin.data && <Stat label="Saldo (12 meses)" value={brl(fin.data.balance)} tone={fin.data.balance >= 0 ? "pos" : "neg"} />}
            <Stat label="Estoque abaixo do mínimo" value={d.lowStock.length} tone={d.lowStock.length ? "neg" : undefined} />
          </div>
        </>
      )}

      <div className="card">
        <h2>Próximos 7 dias</h2>
        <table>
          <tbody>
            {(week.data ?? []).map((e) => (
              <tr key={`${e.kind}${e.id}${e.date}`}>
                <td style={{ width: 90 }}>{fmtDate(e.date)}</td>
                <td style={{ width: 60 }} className="muted">{e.startTime ?? ""}</td>
                <td style={e.done ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>{e.title}</td>
                <td className="muted">{e.kind === "manual" ? "Tarefa" : e.kind === "entrega" ? "Entrega" : "Festa"}</td>
              </tr>
            ))}
            {week.data && !week.data.length && <tr><td className="muted">Nada marcado. <Link to="/calendario">Abrir calendário</Link></td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Próximas entregas</h2>
        <table>
          <tbody>
            {(d?.upcoming ?? []).map((o) => (
              <tr key={o.id}><td>{fmtDate(o.dueDate)}</td><td>#{o.id} · {o.customer}</td><td><span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span></td><td className="muted">Festa {fmtDate(o.eventDate)}</td></tr>
            ))}
            {d && !d.upcoming.length && <tr><td className="muted">Nenhuma entrega agendada. <Link to="/pedidos?aba=pedidos">Criar pedido</Link></td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Mais vendidos</h2>
        <table>
          <tbody>
            {(d?.topProducts ?? []).map((p) => (
              <tr key={p.name}><td>{p.name}</td><td className="num muted">{p.qty} un.</td><td className="num">{brl(p.total)}</td></tr>
            ))}
            {d && !d.topProducts.length && <tr><td className="muted">Ainda sem vendas fechadas.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Estoque em falta</h2>
        <table>
          <tbody>
            {(d?.lowStock ?? []).map((s) => (
              <tr key={s.id}><td>{s.name}</td><td className="num"><span className="badge low">{s.stockQty} {s.unit}</span> <span className="muted">mín. {s.minQty}</span></td></tr>
            ))}
            {d && !d.lowStock.length && <tr><td className="muted">Tudo acima do mínimo.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
