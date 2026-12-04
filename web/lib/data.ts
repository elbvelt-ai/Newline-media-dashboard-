import { pool } from "./db";
import type { User } from "./auth";

export type TicketRow = {
  number: string;
  ticketId: string;
  subject: string;
  status: string;
  priority: string;
  assignee: string;
  category: string;
  type: string;
  created: string | null;
  due: string | null;
  closed: string | null;
  modified: string | null;
};

export type DateRange = { from: Date; to: Date };

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const DAY_MS = 86400000;

/**
 * Every query is scoped here: a non-master user can only ever see their own categories,
 * and `market` (the master's filter) is ignored for them.
 *
 * `range`, when given, is the single source of truth for the whole dashboard — KPIs, both
 * charts, and every breakdown narrow to it, not just the Tickets list. With no range
 * ("All time"), each metric keeps its own original fixed window (today / this month / last
 * 12 months / last 30 days), which is the dashboard's default view.
 */
/** True if the given Zoho ticket_id is within this user's scope (master sees everything;
 * a market login only sees tickets whose category is one of its own). Used to gate the
 * per-ticket conversation-history API so a market login can't probe arbitrary ticket IDs. */
export async function ticketInScope(user: User, ticketId: string): Promise<boolean> {
  const { rows } = await pool.query(
    `SELECT 1 FROM tickets WHERE ticket_id = $1 AND ($2::boolean OR category = ANY($3::text[])) LIMIT 1`,
    [ticketId, user.isMaster, user.categories]
  );
  return rows.length > 0;
}

export async function getDashboard(user: User, market: string | null, range: DateRange | null = null) {
  const m = user.isMaster ? market : null;
  const p = [user.isMaster, user.categories, m];
  const scope = `FROM tickets t WHERE ($1::boolean OR t.category = ANY($2::text[])) AND ($3::text IS NULL OR t.category = $3)`;
  const asg = `COALESCE(NULLIF(t.assignee,''),'Unassigned')`;
  const OPEN = `t.status <> 'Closed'`;
  const CLOSED = `t.status = 'Closed'`;

  // Shared "narrow by created_time" clause used wherever a metric has no fixed window of its
  // own in all-time mode (open tickets, overdue, stale, open-by-analyst, type/market breakdowns,
  // the ticket list itself) — unrestricted when no range is selected, just like before.
  const createdInRange = range ? `AND t.created_time BETWEEN $4 AND $5` : "";
  const prParams = range ? [...p, range.from, range.to] : p;

  // Previous period of equal length, for the "vs previous period" comparison chip.
  const prevFrom = range ? new Date(range.from.getTime() - (range.to.getTime() - range.from.getTime())) : null;
  const prevTo = range ? range.from : null;
  const kpiParams = range ? [...p, range.from, range.to, prevFrom, prevTo] : p;

  // Volume chart: bucket by month across the selected range, or the trailing 12 months when none is set.
  const volumeFrom = range ? range.from : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 11, 1));
  const volumeTo = range ? range.to : new Date();

  // Daily-closed chart: bucket by day across the selected range (clipped to its last 90 days
  // so a long custom range doesn't blow up the chart), or the trailing 30 days when none is set.
  const dailyTo = range ? range.to : new Date();
  const dailyFromUnclipped = range ? range.from : new Date(Date.now() - 29 * DAY_MS);
  const dailyFrom = range && dailyTo.getTime() - dailyFromUnclipped.getTime() > 90 * DAY_MS
    ? new Date(dailyTo.getTime() - 89 * DAY_MS)
    : dailyFromUnclipped;

  const [kpi, hours, created, closed, daily, aOpen, aMonth, types, markets, tickets, synced, allMarkets] = await Promise.all([
    pool.query(
      `SELECT
        count(*) FILTER (WHERE ${OPEN} ${createdInRange})::int AS open,
        count(*) FILTER (WHERE ${CLOSED} AND t.closed_time::date = current_date)::int AS closed_today,
        count(*) FILTER (WHERE ${CLOSED} AND t.closed_time >= date_trunc('month', now()))::int AS closed_month,
        count(*) FILTER (WHERE ${CLOSED} AND t.closed_time >= date_trunc('month', now()) - interval '1 month' AND t.closed_time < date_trunc('month', now()))::int AS closed_last_month,
        count(*) FILTER (WHERE ${CLOSED} ${range ? "AND t.closed_time BETWEEN $4 AND $5" : "AND false"})::int AS closed_period,
        count(*) FILTER (WHERE ${CLOSED} ${range ? "AND t.closed_time BETWEEN $6 AND $7" : "AND false"})::int AS prev_period_closed,
        count(*) FILTER (WHERE ${OPEN} AND t.due_date < now() ${createdInRange})::int AS overdue,
        count(*) FILTER (WHERE ${OPEN} AND COALESCE(t.modified_time, t.created_time) < now() - interval '14 days' ${createdInRange})::int AS stale,
        round((avg(extract(epoch FROM t.closed_time - t.created_time) / 3600) FILTER (WHERE ${CLOSED} ${range ? "AND t.closed_time BETWEEN $4 AND $5" : "AND t.closed_time IS NOT NULL"}))::numeric, 1)::float8 AS avg_hours
       ${scope}`, kpiParams),
    pool.query(
      `SELECT COALESCE(sum(e.hours), 0)::float8 AS h
       FROM ticket_time_entries e JOIN tickets t ON t.ticket_id = e.ticket_id
       WHERE ($1::boolean OR t.category = ANY($2::text[])) AND ($3::text IS NULL OR t.category = $3)
         AND (${range ? "e.entry_date BETWEEN $4 AND $5" : "e.entry_date >= date_trunc('week', now())"})`, prParams),
    pool.query(`SELECT to_char(date_trunc('month', t.created_time), 'YYYY-MM') AS k, count(*)::int AS n ${scope}
                AND t.created_time BETWEEN $4 AND $5 GROUP BY 1`, [...p, volumeFrom, volumeTo]),
    pool.query(`SELECT to_char(date_trunc('month', t.closed_time), 'YYYY-MM') AS k, count(*)::int AS n ${scope}
                AND ${CLOSED} AND t.closed_time BETWEEN $4 AND $5 GROUP BY 1`, [...p, volumeFrom, volumeTo]),
    pool.query(`SELECT t.closed_time::date::text AS d, ${asg} AS a, count(*)::int AS n ${scope}
                AND ${CLOSED} AND t.closed_time BETWEEN $4 AND $5 GROUP BY 1, 2`, [...p, dailyFrom, dailyTo]),
    pool.query(`SELECT ${asg} AS name, count(*)::int AS n ${scope} AND ${OPEN} ${createdInRange} GROUP BY 1 ORDER BY 2 DESC`, prParams),
    pool.query(`SELECT ${asg} AS name, count(*)::int AS n ${scope}
                AND ${CLOSED} AND (${range ? "t.closed_time BETWEEN $4 AND $5" : "t.closed_time >= date_trunc('month', now())"}) GROUP BY 1 ORDER BY 2 DESC`, prParams),
    pool.query(`SELECT COALESCE(NULLIF(t.sub_category,''),'Untyped') AS name, count(*)::int AS n ${scope} ${createdInRange} GROUP BY 1 ORDER BY 2 DESC`, prParams),
    pool.query(`SELECT COALESCE(NULLIF(t.category,''),'Untagged') AS name, count(*)::int AS n ${scope} ${createdInRange} GROUP BY 1 ORDER BY 2 DESC`, prParams),
    pool.query(
      `SELECT COALESCE(t.ticket_number, t.ticket_id) AS number, t.ticket_id, t.subject, t.status, t.priority, ${asg} AS assignee,
              COALESCE(NULLIF(t.category,''),'Untagged') AS category, COALESCE(NULLIF(t.sub_category,''),'Untyped') AS type,
              t.created_time, t.due_date, t.closed_time, t.modified_time
       ${scope}
       ${createdInRange}
       ORDER BY t.created_time DESC LIMIT 1500`, prParams),
    pool.query(`SELECT max(updated_at) AS s FROM tickets`),
    user.isMaster
      ? pool.query(`SELECT DISTINCT category AS name FROM tickets WHERE category IS NOT NULL AND category <> '' ORDER BY 1`)
      : Promise.resolve({ rows: [] as { name: string }[] }),
  ]);

  // Volume chart buckets: one per month spanned by the active window (range, or trailing 12 months).
  const months: string[] = [];
  {
    const start = new Date(Date.UTC(volumeFrom.getUTCFullYear(), volumeFrom.getUTCMonth(), 1));
    const end = new Date(Date.UTC(volumeTo.getUTCFullYear(), volumeTo.getUTCMonth(), 1));
    for (let d = start; d <= end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      months.push(d.toISOString().slice(0, 7));
    }
  }
  const cm = new Map<string, number>(created.rows.map((r) => [r.k, r.n]));
  const xm = new Map<string, number>(closed.rows.map((r) => [r.k, r.n]));
  const volume = months.map((k) => ({
    month: new Date(k + "-01T00:00:00Z").toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
    created: cm.get(k) ?? 0,
    closed: xm.get(k) ?? 0,
  }));

  // Closed by day, stacked per analyst, across the active window (range, clipped to 90 days, or trailing 30 days).
  const analysts = [...new Set<string>(daily.rows.map((r) => r.a))];
  const byDay = new Map<string, Record<string, number | string>>();
  const spanDays = Math.round((dailyTo.getTime() - dailyFrom.getTime()) / DAY_MS);
  for (let i = spanDays; i >= 0; i--) {
    const d = new Date(dailyTo.getTime() - i * DAY_MS).toISOString().slice(0, 10);
    byDay.set(d, { day: d.slice(5) });
  }
  for (const r of daily.rows) {
    const row = byDay.get(r.d);
    if (row) row[r.a] = r.n;
  }

  return {
    kpi: { ...kpi.rows[0], hours_week: hours.rows[0].h },
    volume,
    daily: { analysts, rows: [...byDay.values()] },
    analystOpen: aOpen.rows as { name: string; n: number }[],
    analystMonth: aMonth.rows as { name: string; n: number }[],
    types: types.rows as { name: string; n: number }[],
    markets: markets.rows as { name: string; n: number }[],
    marketList: allMarkets.rows.map((r) => r.name as string),
    syncedAt: iso(synced.rows[0].s),
    tickets: tickets.rows.map(
      (r): TicketRow => ({
        number: r.number, ticketId: r.ticket_id, subject: r.subject ?? "", status: r.status ?? "", priority: r.priority ?? "",
        assignee: r.assignee, category: r.category, type: r.type,
        created: iso(r.created_time), due: iso(r.due_date), closed: iso(r.closed_time), modified: iso(r.modified_time),
      })
    ),
  };
}
