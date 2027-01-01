import { and, desc, eq, gte, lte, ne, or, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import {
  EVENT_CATEGORIES, RECURRENCES, calendarEvents, calendarExceptions, customers, db, orderItems, orders, supplies, transactions,
} from "../db/index.js";
import { dayBefore, occurrences } from "../lib/recurrence.js";

export const financeRouter = Router();

const round2 = (n: number) => Math.round(n * 100) / 100;

const txBody = z.object({
  type: z.enum(["receita", "despesa"]),
  amount: z.number().positive(),
  category: z.string().min(1).default("Geral"),
  description: z.string().min(1),
  date: z.string().date(),
  orderId: z.number().int().nullish(),
});

financeRouter.get("/transactions", async (req, res) => {
  const { from, to } = z.object({ from: z.string().date().optional(), to: z.string().date().optional() }).parse(req.query);
  const rows = await db
    .select()
    .from(transactions)
    .where(and(from ? gte(transactions.date, from) : undefined, to ? lte(transactions.date, to) : undefined))
    .orderBy(desc(transactions.date), desc(transactions.id));
  res.json(rows);
});

financeRouter.post("/transactions", async (req, res) => {
  const [row] = await db.insert(transactions).values(txBody.parse(req.body)).returning();
  res.status(201).json(row);
});

financeRouter.put("/transactions/:id", async (req, res) => {
  const [row] = await db
    .update(transactions)
    .set(txBody.parse(req.body))
    .where(eq(transactions.id, Number(req.params["id"])))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Lançamento não encontrado." });
    return;
  }
  res.json(row);
});

financeRouter.delete("/transactions/:id", async (req, res) => {
  await db.delete(transactions).where(eq(transactions.id, Number(req.params["id"])));
  res.status(204).end();
});

/** Receitas, despesas e saldo por mês dos últimos 12 meses + a receber. */
financeRouter.get("/finance/summary", async (_req, res) => {
  const monthly = await db
    .select({
      month: sql<string>`to_char(${transactions.date}, 'YYYY-MM')`,
      type: transactions.type,
      total: sql<number>`sum(${transactions.amount})`.mapWith(Number),
    })
    .from(transactions)
    .where(gte(transactions.date, sql`(date_trunc('month', current_date) - interval '11 months')::date`))
    .groupBy(sql`1`, transactions.type)
    .orderBy(sql`1`);

  const months = new Map<string, { month: string; receitas: number; despesas: number }>();
  for (const r of monthly) {
    const m = months.get(r.month) ?? { month: r.month, receitas: 0, despesas: 0 };
    if (r.type === "receita") m.receitas = round2(r.total);
    else m.despesas = round2(r.total);
    months.set(r.month, m);
  }

  const open = await db.select().from(orders).where(and(ne(orders.status, "cancelado"), ne(orders.status, "orcamento")));
  let receivable = 0;
  for (const o of open) {
    const [t] = await db
      .select({ total: sql<number>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPrice}), 0)`.mapWith(Number) })
      .from(orderItems)
      .where(eq(orderItems.orderId, o.id));
    const [p] = await db
      .select({ paid: sql<number>`coalesce(sum(${transactions.amount}), 0)`.mapWith(Number) })
      .from(transactions)
      .where(and(eq(transactions.orderId, o.id), eq(transactions.type, "receita")));
    receivable += Math.max(0, t.total - o.discount - p.paid);
  }

  const list = [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
  const totalIn = list.reduce((s, m) => s + m.receitas, 0);
  const totalOut = list.reduce((s, m) => s + m.despesas, 0);
  res.json({ months: list, totalIn: round2(totalIn), totalOut: round2(totalOut), balance: round2(totalIn - totalOut), receivable: round2(receivable) });
});

// ---- Calendário ----
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida (use HH:MM).");
const eventBody = z
  .object({
    title: z.string().min(1, "Informe o título."),
    date: z.string().date(),
    notes: z.string().nullish(),
    startTime: time.nullish(),
    endTime: time.nullish(),
    category: z.enum(EVENT_CATEGORIES).default("tarefa"),
    freq: z.enum(RECURRENCES).default("none"),
    interval: z.number().int().min(1).max(99).default(1),
    weekdays: z.array(z.number().int().min(0).max(6)).default([]),
    until: z.string().date().nullish(),
  })
  .refine((b) => !b.startTime || !b.endTime || b.endTime > b.startTime, { message: "O fim precisa ser depois do início." })
  .refine((b) => !b.until || b.until >= b.date, { message: "O fim da repetição precisa ser depois da primeira data." });

const toRow = (b: z.infer<typeof eventBody>) => ({
  title: b.title,
  date: b.date,
  notes: b.notes ?? null,
  startTime: b.startTime ?? null,
  endTime: b.endTime ?? null,
  category: b.category,
  freq: b.freq,
  interval: b.interval,
  weekdays: b.freq === "weekly" && b.weekdays.length ? [...new Set(b.weekdays)].sort().join(",") : null,
  until: b.freq === "none" ? null : (b.until ?? null),
});

const scopeBody = z.object({ scope: z.enum(["this", "following", "all"]).default("all"), occurrenceDate: z.string().date().optional() });

/** Eventos do período: entregas e festas dos pedidos + tarefas (com as repetições já expandidas). */
financeRouter.get("/calendar", async (req, res) => {
  const { from, to } = z.object({ from: z.string().date(), to: z.string().date() }).parse(req.query);
  const active = ne(orders.status, "cancelado");
  const rows = await db
    .select({ id: orders.id, status: orders.status, eventDate: orders.eventDate, dueDate: orders.dueDate, customer: customers.name })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(and(active, ne(orders.status, "entregue")));

  const events: {
    kind: "entrega" | "festa" | "manual"; id: number; date: string; title: string; orderId?: number;
    startTime?: string | null; endTime?: string | null; category?: string; notes?: string | null; done?: boolean;
    series?: { date: string; freq: string; interval: number; weekdays: number[]; until: string | null };
  }[] = [];
  for (const o of rows) {
    if (o.dueDate && o.dueDate >= from && o.dueDate <= to)
      events.push({ kind: "entrega", id: o.id, orderId: o.id, date: o.dueDate, title: `Entrega #${o.id} · ${o.customer}` });
    if (o.eventDate && o.eventDate >= from && o.eventDate <= to)
      events.push({ kind: "festa", id: o.id, orderId: o.id, date: o.eventDate, title: `Festa · ${o.customer} (#${o.id})` });
  }

  // Tarefas que podem cair no período: avulsas dentro dele, ou séries que começaram antes do fim e não terminaram antes do início.
  const manual = await db
    .select()
    .from(calendarEvents)
    .where(and(lte(calendarEvents.date, to), or(ne(calendarEvents.freq, "none"), gte(calendarEvents.date, from)), or(sql`${calendarEvents.until} is null`, gte(calendarEvents.until, from))));
  const exceptions = manual.length
    ? await db.select().from(calendarExceptions).where(and(gte(calendarExceptions.date, from), lte(calendarExceptions.date, to)))
    : [];
  const skip = new Set(exceptions.filter((x) => x.kind === "skip").map((x) => `${x.eventId}|${x.date}`));
  const done = new Set(exceptions.filter((x) => x.kind === "done").map((x) => `${x.eventId}|${x.date}`));
  for (const e of manual) {
    const series = {
      date: e.date,
      freq: e.freq,
      interval: e.interval,
      weekdays: (e.weekdays ?? "").split(",").filter(Boolean).map(Number),
      until: e.until,
    };
    for (const d of occurrences(e, from, to)) {
      if (skip.has(`${e.id}|${d}`)) continue;
      events.push({
        kind: "manual", id: e.id, date: d, title: e.title, notes: e.notes, startTime: e.startTime, endTime: e.endTime,
        category: e.category, done: done.has(`${e.id}|${d}`), series,
      });
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  res.json(events);
});

financeRouter.post("/calendar/events", async (req, res) => {
  const [row] = await db.insert(calendarEvents).values(toRow(eventBody.parse(req.body))).returning();
  res.status(201).json(row);
});

/**
 * Edita uma tarefa. Em série: `scope` "this" altera só o dia `occurrenceDate`, "following" altera esse dia e os próximos,
 * "all" altera a série inteira.
 */
financeRouter.put("/calendar/events/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  const { scope, occurrenceDate } = scopeBody.parse(req.body);
  const body = eventBody.parse(req.body);
  const [orig] = await db.select().from(calendarEvents).where(eq(calendarEvents.id, id));
  if (!orig) {
    res.status(404).json({ error: "Tarefa não encontrada." });
    return;
  }
  if (orig.freq === "none" || scope === "all") {
    const [row] = await db.update(calendarEvents).set(toRow(body)).where(eq(calendarEvents.id, id)).returning();
    res.json(row);
    return;
  }
  if (!occurrenceDate) {
    res.status(400).json({ error: "Informe o dia da ocorrência." });
    return;
  }
  const row = await db.transaction(async (tx) => {
    if (scope === "this") {
      // A ocorrência vira uma tarefa avulsa e some da série.
      await tx.insert(calendarExceptions).values({ eventId: id, date: occurrenceDate, kind: "skip" }).onConflictDoNothing();
      const [single] = await tx.insert(calendarEvents).values({ ...toRow(body), freq: "none", until: null, weekdays: null, date: body.date }).returning();
      return single;
    }
    // "following": a série antiga termina na véspera e uma nova começa nesse dia.
    if (occurrenceDate <= orig.date) {
      const [same] = await tx.update(calendarEvents).set(toRow(body)).where(eq(calendarEvents.id, id)).returning();
      return same;
    }
    await tx.update(calendarEvents).set({ until: dayBefore(occurrenceDate) }).where(eq(calendarEvents.id, id));
    const [next] = await tx.insert(calendarEvents).values(toRow(body)).returning();
    return next;
  });
  res.json(row);
});

financeRouter.delete("/calendar/events/:id", async (req, res) => {
  const id = Number(req.params["id"]);
  const { scope, occurrenceDate } = scopeBody.parse(req.query);
  const [orig] = await db.select().from(calendarEvents).where(eq(calendarEvents.id, id));
  if (!orig) {
    res.status(204).end();
    return;
  }
  if (orig.freq === "none" || scope === "all" || (scope === "following" && (!occurrenceDate || occurrenceDate <= orig.date))) {
    await db.delete(calendarEvents).where(eq(calendarEvents.id, id));
  } else if (!occurrenceDate) {
    res.status(400).json({ error: "Informe o dia da ocorrência." });
    return;
  } else if (scope === "this") {
    await db.insert(calendarExceptions).values({ eventId: id, date: occurrenceDate, kind: "skip" }).onConflictDoNothing();
  } else {
    await db.update(calendarEvents).set({ until: dayBefore(occurrenceDate) }).where(eq(calendarEvents.id, id));
  }
  res.status(204).end();
});

/** Marca ou desmarca uma tarefa como concluída naquele dia. */
financeRouter.post("/calendar/events/:id/done", async (req, res) => {
  const id = Number(req.params["id"]);
  const { date, done } = z.object({ date: z.string().date(), done: z.boolean() }).parse(req.body);
  if (done) await db.insert(calendarExceptions).values({ eventId: id, date, kind: "done" }).onConflictDoNothing();
  else await db.delete(calendarExceptions).where(and(eq(calendarExceptions.eventId, id), eq(calendarExceptions.date, date), eq(calendarExceptions.kind, "done")));
  res.status(204).end();
});

// ---- Painel ----
financeRouter.get("/dashboard", async (_req, res) => {
  const statusRows = await db
    .select({ status: orders.status, total: sql<number>`count(*)`.mapWith(Number) })
    .from(orders)
    .groupBy(orders.status);

  // Valor e custo de cada pedido (itens x quantidade, menos desconto).
  const perOrder = await db
    .select({
      id: orders.id,
      status: orders.status,
      dueDate: orders.dueDate,
      createdAt: orders.createdAt,
      discount: orders.discount,
      total: sql<number>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPrice}), 0)`.mapWith(Number),
      cost: sql<number>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitCost}), 0)`.mapWith(Number),
    })
    .from(orders)
    .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
    .groupBy(orders.id);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const todayIso = now.toLocaleDateString("sv-SE");
  const net = (o: (typeof perOrder)[number]) => o.total - o.discount;
  const quotes = perOrder.filter((o) => o.status === "orcamento");
  const sold = perOrder.filter((o) => o.status !== "orcamento" && o.status !== "cancelado");
  const soldMonth = sold.filter((o) => o.createdAt >= monthStart);
  const late = perOrder.filter((o) => ["aprovado", "producao", "pronto"].includes(o.status) && o.dueDate && o.dueDate < todayIso);
  const monthTotal = soldMonth.reduce((s, o) => s + net(o), 0);
  const monthCost = soldMonth.reduce((s, o) => s + o.cost, 0);
  const allTotal = sold.reduce((s, o) => s + net(o), 0);

  const [cash] = await db
    .select({
      receitas: sql<number>`coalesce(sum(case when ${transactions.type} = 'receita' then ${transactions.amount} end), 0)`.mapWith(Number),
      despesas: sql<number>`coalesce(sum(case when ${transactions.type} = 'despesa' then ${transactions.amount} end), 0)`.mapWith(Number),
    })
    .from(transactions)
    .where(gte(transactions.date, monthStart.toLocaleDateString("sv-SE")));

  const topProducts = await db
    .select({
      name: orderItems.description,
      qty: sql<number>`sum(${orderItems.quantity})`.mapWith(Number),
      total: sql<number>`sum(${orderItems.quantity} * ${orderItems.unitPrice})`.mapWith(Number),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(ne(orders.status, "orcamento"), ne(orders.status, "cancelado")))
    .groupBy(orderItems.description)
    .orderBy(desc(sql`sum(${orderItems.quantity} * ${orderItems.unitPrice})`))
    .limit(5);
  const low = await db
    .select()
    .from(supplies)
    .where(sql`${supplies.stockQty} <= ${supplies.minQty}`)
    .orderBy(supplies.name);
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = await db
    .select({ id: orders.id, dueDate: orders.dueDate, eventDate: orders.eventDate, status: orders.status, customer: customers.name })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(and(ne(orders.status, "cancelado"), ne(orders.status, "entregue"), gte(orders.dueDate, today)))
    .orderBy(orders.dueDate)
    .limit(8);
  res.json({
    ordersByStatus: Object.fromEntries(statusRows.map((r) => [r.status, r.total])),
    lowStock: low,
    upcoming,
    quotes: { count: quotes.length, total: round2(quotes.reduce((s, o) => s + net(o), 0)) },
    lateOrders: late.length,
    month: {
      salesCount: soldMonth.length,
      sales: round2(monthTotal),
      estimatedProfit: round2(monthTotal - monthCost),
      marginPct: monthTotal > 0 ? round2(((monthTotal - monthCost) / monthTotal) * 100) : 0,
      received: round2(cash.receitas),
      expenses: round2(cash.despesas),
      cashBalance: round2(cash.receitas - cash.despesas),
    },
    averageTicket: sold.length ? round2(allTotal / sold.length) : 0,
    topProducts: topProducts.map((p) => ({ ...p, total: round2(p.total) })),
  });
});
