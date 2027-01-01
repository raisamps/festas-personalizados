import type { calendarEvents } from "../db/schema.js";

type Series = Pick<typeof calendarEvents.$inferSelect, "date" | "freq" | "interval" | "weekdays" | "until">;

const DAY = 86_400_000;
const MAX_RANGE_DAYS = 400;

const toUtc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/** Datas (YYYY-MM-DD) em que a série ocorre dentro de [from, to]. */
export function occurrences(s: Series, from: string, to: string): string[] {
  const start = toUtc(s.date);
  const lo = Math.max(start, toUtc(from));
  const hi = Math.min(toUtc(to), s.until ? toUtc(s.until) : Infinity, lo + MAX_RANGE_DAYS * DAY);
  if (hi < lo) return [];
  if (s.freq === "none") return start >= toUtc(from) && start <= toUtc(to) ? [s.date] : [];

  const every = Math.max(1, s.interval);
  const startDate = new Date(start);
  const weekdays = new Set((s.weekdays ?? "").split(",").filter(Boolean).map(Number));
  if (s.freq === "weekly" && weekdays.size === 0) weekdays.add(startDate.getUTCDay());
  const startWeekSunday = start - startDate.getUTCDay() * DAY;

  const out: string[] = [];
  for (let t = lo; t <= hi; t += DAY) {
    const d = new Date(t);
    let hit = false;
    if (s.freq === "daily") {
      hit = Math.round((t - start) / DAY) % every === 0;
    } else if (s.freq === "weekly") {
      const week = Math.floor((t - startWeekSunday) / (7 * DAY));
      hit = week % every === 0 && weekdays.has(d.getUTCDay());
    } else if (s.freq === "monthly") {
      const months = (d.getUTCFullYear() - startDate.getUTCFullYear()) * 12 + d.getUTCMonth() - startDate.getUTCMonth();
      // Mês sem o dia 31 (por exemplo) ocorre no último dia.
      const target = Math.min(startDate.getUTCDate(), daysInMonth(d.getUTCFullYear(), d.getUTCMonth()));
      hit = months % every === 0 && d.getUTCDate() === target;
    } else if (s.freq === "yearly") {
      const years = d.getUTCFullYear() - startDate.getUTCFullYear();
      const target = Math.min(startDate.getUTCDate(), daysInMonth(d.getUTCFullYear(), startDate.getUTCMonth()));
      hit = years % every === 0 && d.getUTCMonth() === startDate.getUTCMonth() && d.getUTCDate() === target;
    }
    if (hit) out.push(toIso(t));
  }
  return out;
}

/** Dia anterior a uma data ISO. */
export const dayBefore = (iso: string) => toIso(toUtc(iso) - DAY);
