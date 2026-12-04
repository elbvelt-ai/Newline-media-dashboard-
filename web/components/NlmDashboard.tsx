"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { BarChart3, CalendarDays, Clock3, Filter, LayoutDashboard, ListChecks, LogOut, Moon, ShieldCheck, Sun, TriangleAlert, TrendingUp } from "lucide-react";
import { Dock, Metric, Panel, dashboardStyles, type DockItem } from "@/components/ui/glassy-dashboard";
import { BACKGROUND, LOGO } from "@/lib/assets";
import { VolumeChart, DailyStacked, HBar, Donut } from "@/components/Charts";
import TicketTable from "@/components/TicketTable";
import { logout } from "@/app/login/actions";
import type { getDashboard } from "@/lib/data";

type Data = Awaited<ReturnType<typeof getDashboard>>;
type View = "overview" | "breakdown" | "tickets";

// The real New Line Media logo — same source the proposal-email workflow already pulls from,
// so both places stay in sync if the file is ever replaced.
const NLM_LOGO = LOGO;

const ITEMS: (DockItem & { description: string })[] = [
  { id: "overview", label: "Overview", short: "Overview", icon: LayoutDashboard, description: "Open work, what is closing, and what needs attention." },
  { id: "breakdown", label: "Breakdown", short: "Breakdown", icon: BarChart3, description: "Where tickets come from: type, market and team." },
  { id: "tickets", label: "Tickets", short: "Tickets", icon: ListChecks, description: "Every open ticket, unassigned first, grouped by station." },
];

const RANGE_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "custom", label: "Custom range…" },
];

// Small additions on top of the component's stylesheet
const extraStyles = `
.nlm-kpis{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
.gd-metric[data-tone="coral"] .gd-metric-value{color:var(--gd-coral)}
.nlm-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))}
.nlm-select{border:0;background:transparent;font-weight:750;font-size:12px;min-inline-size:0;max-inline-size:100%}
.nlm-select option{color:var(--gd-ink);background:var(--gd-surface)}
.nlm-label{font-size:12px;font-weight:750;padding-inline:6px}
.gd-table-scroll tr.sec td{font-size:11px;font-weight:850;letter-spacing:.04em;text-transform:uppercase;border-top:0;padding-top:18px;color:var(--gd-teal)}
.gd-table-scroll tr.grp td{background:var(--gd-inner);font-size:10px;font-weight:850;letter-spacing:.06em;text-transform:uppercase;color:var(--gd-muted)}
.gd-table-scroll td.s{white-space:normal;min-inline-size:200px}
.gd-table-scroll th{cursor:pointer;user-select:none}
.nlm-od{color:var(--gd-coral);font-weight:850;font-size:10px;margin-inline-start:4px}
.nlm-out{margin:0;display:contents}
.nlm-range-icon{margin-inline-start:10px}
.nlm-range-date{border:0;background:transparent;font-weight:750;font-size:12px;color:inherit}
.nlm-range-go{font-size:11px;font-weight:750;padding:4px 10px;border-radius:999px;border:0;background:var(--gd-teal);color:#fff;cursor:pointer}
@media (max-width:760px){.nlm-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.gd-ticket-row{cursor:pointer}
.gd-ticket-row:hover,.gd-ticket-row:focus-visible{background:var(--gd-inner)}
.nlm-zoho-link{display:inline-flex;margin-inline-start:6px;color:var(--gd-muted);vertical-align:middle;opacity:0;transition:opacity .12s}
.nlm-zoho-link svg{width:12px;height:12px}
.gd-ticket-row:hover .nlm-zoho-link,.gd-ticket-row:focus-visible .nlm-zoho-link{opacity:1}
.nlm-zoho-open{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:750;color:var(--gd-teal);margin-block-end:12px}
.nlm-zoho-open svg{width:13px;height:13px}
.nlm-metric-link{all:unset;display:contents;cursor:pointer}
.nlm-metric-link:hover .gd-metric,.nlm-metric-link:focus-visible .gd-metric{outline:2px solid var(--gd-teal);outline-offset:2px}
.gd-thread-list{display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow-y:auto}
.gd-thread-entry{border:1px solid var(--gd-border,rgba(127,127,127,.2));border-radius:10px;padding:10px 12px}
.gd-thread-entry[data-dir="out"]{border-inline-start:3px solid var(--gd-teal)}
.gd-thread-entry[data-dir="in"]{border-inline-start:3px solid var(--gd-coral)}
.gd-thread-head{display:flex;align-items:center;gap:6px;width:100%;background:transparent;border:0;cursor:pointer;text-align:start;font-size:12px;font-weight:750;color:inherit;padding:0}
.gd-thread-author{font-weight:850}
.gd-thread-tag{font-size:10px;font-weight:850;text-transform:uppercase;letter-spacing:.04em;color:var(--gd-muted);background:var(--gd-inner);padding:2px 6px;border-radius:999px}
.gd-thread-time{margin-inline-start:auto;color:var(--gd-muted);font-weight:650;white-space:nowrap}
.gd-thread-summary{margin:6px 0 0;font-size:12px;color:var(--gd-muted);line-height:1.5}
.gd-thread-body{margin-top:6px}
.gd-thread-html{font-size:13px;line-height:1.5;max-width:100%;overflow-x:auto}
.gd-thread-html img{max-width:100%;height:auto}
`;

// Wraps a Metric so the whole card is clickable without disturbing the KPI grid's layout —
// `display:contents` makes the button invisible to layout, so the grid still sees the
// Metric's own <article> as the direct grid item.
function ClickableMetric({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="nlm-metric-link" onClick={onClick}>
      {children}
    </button>
  );
}

function usePersistedTheme() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("nlm-theme"); } catch {}
    setTheme(saved === "dark" || saved === "light" ? saved : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }, []);
  const toggle = () => setTheme(t => {
    const n = t === "light" ? "dark" : "light";
    try { localStorage.setItem("nlm-theme", n); } catch {}
    return n;
  });
  return [theme, toggle] as const;
}

function RangePicker({ range, rangeFrom, rangeTo }: { range: string | null; rangeFrom: string | null; rangeTo: string | null }) {
  const [customOpen, setCustomOpen] = useState(range === "custom");
  return (
    <>
      <CalendarDays aria-hidden="true" className="nlm-range-icon" style={{ width: 14, height: 14 }} />
      <select
        name="range"
        className="nlm-select"
        aria-label="Date range"
        defaultValue={range ?? "all"}
        onChange={e => {
          const v = e.currentTarget.value;
          setCustomOpen(v === "custom");
          if (v !== "custom") e.currentTarget.form?.requestSubmit();
        }}
      >
        {RANGE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {customOpen && (
        <>
          <input type="date" name="from" defaultValue={rangeFrom ?? ""} className="nlm-range-date" aria-label="From date" />
          <span aria-hidden="true">–</span>
          <input type="date" name="to" defaultValue={rangeTo ?? ""} className="nlm-range-date" aria-label="To date" />
          <button type="submit" className="nlm-range-go">Apply</button>
        </>
      )}
    </>
  );
}

export default function NlmDashboard({ data, label, isMaster, market, showAnalysts, range, rangeFrom, rangeTo }: {
  data: Data;
  label: string;
  isMaster: boolean;
  market: string | null;
  showAnalysts: boolean;
  range: string | null;
  rangeFrom: string | null;
  rangeTo: string | null;
}) {
  const [view, setView] = useState<View>("overview");
  const [theme, toggleTheme] = usePersistedTheme();
  const [ticketsQuery, setTicketsQuery] = useState("");
  const [ticketsStatus, setTicketsStatus] = useState<"open" | "closed" | "stale" | "overdue">("open");
  const [ticketsRange, setTicketsRange] = useState<{ range: "7" | "14" | "30" | "60" | "90" | "all" | "custom"; from?: string; to?: string }>({ range: "all" });

  useEffect(() => {
    const read = () => {
      const h = location.hash.slice(1) as View;
      setView(ITEMS.some(i => i.id === h) ? h : "overview");
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);

  const select = (next: View) => {
    if (location.hash !== `#${next}`) history.pushState(null, "", `#${next}`);
    setView(next);
  };

  // Lets the "Open by analyst" / "Closed by analyst" workload bars jump straight to that
  // analyst's own tickets — the Tickets search already matches on assignee, so no new
  // filtering logic is needed, just carrying over which status bucket was clicked.
  const goToAnalyst = (name: string, status: "open" | "closed") => {
    setTicketsQuery(name === "Unassigned" ? "" : name);
    setTicketsStatus(status);
    setTicketsRange({ range: "all" });
    select("tickets");
  };

  // Lets the Overview KPI cards jump to the Tickets tab pre-filtered to whatever that card
  // was counting, so a number on a card is never a dead end.
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const monthStartStr = () => new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10);
  const goToKpi = (status: "open" | "closed" | "stale" | "overdue", dateRange?: { from: string; to: string }) => {
    setTicketsQuery("");
    setTicketsStatus(status);
    setTicketsRange(dateRange ? { range: "custom", ...dateRange } : { range: "all" });
    select("tickets");
  };

  // Mirrors the dashboard-wide date range (the same one the KPI numbers themselves are
  // computed from) into the from/to shape the Tickets tab's own date filter understands, so
  // drilling into "Closed in period" shows exactly the tickets that period counted.
  const activeRangeAsDates = (): { from: string; to: string } | undefined => {
    if (!rangeActive) return undefined;
    if (range === "custom" && rangeFrom && rangeTo) return { from: rangeFrom, to: rangeTo };
    const days = range === "24h" ? 0 : range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : null;
    if (days === null) return undefined;
    const to = new Date();
    const from = new Date(to.getTime() - days * 86400000);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  };

  const k = data.kpi;
  const delta = k.closed_month - k.closed_last_month;
  const current = ITEMS.find(i => i.id === view)!;
  const scoped = isMaster && !market;
  const synced = data.syncedAt
    ? new Date(data.syncedAt).toLocaleString("en-US", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC"
    : "never";
  const rangeLabel = RANGE_OPTIONS.find(o => o.value === (range ?? "all"))?.label;
  // When a date range is picked, every KPI, chart and breakdown below narrows to it —
  // not just the Tickets list. "All time" (the default) keeps each metric's own fixed window.
  const rangeActive = !!rangeLabel && rangeLabel !== "All time";
  const periodDelta = k.closed_period - k.prev_period_closed;

  return (
    <div className="gd-app" data-theme={theme} style={{ "--gd-panel-frost": "12px" } as CSSProperties}>
      <style>{dashboardStyles + extraStyles}</style>
      <img className="gd-background" src={BACKGROUND} alt="" aria-hidden="true" fetchPriority="high" />
      <div className="gd-surround">
        <header className="gd-top">
          <div className="gd-brand">
            <span className="gd-logo" aria-hidden="true">
              <img src={NLM_LOGO} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
            </span>
            <div><strong>NEW LINE MEDIA</strong><small>Support dashboard</small></div>
          </div>

          {isMaster && data.marketList.length > 0 ? (
            <form method="get" className="gd-ask" style={{ cursor: "default" }}>
              <span className="gd-orb" aria-hidden="true" />
              <Filter aria-hidden="true" style={{ width: 14, height: 14 }} />
              <select name="market" className="nlm-select" aria-label="Market" defaultValue={market ?? ""} onChange={e => e.currentTarget.form?.requestSubmit()}>
                <option value="">{label}: all markets</option>
                {data.marketList.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
              <RangePicker range={range} rangeFrom={rangeFrom} rangeTo={rangeTo} />
            </form>
          ) : (
            <form method="get" className="gd-ask" style={{ cursor: "default" }}>
              <span className="gd-orb" aria-hidden="true" />
              <span className="gd-prompt">{label}</span>
              <RangePicker range={range} rangeFrom={rangeFrom} rangeTo={rangeTo} />
            </form>
          )}

          <div className="gd-top-actions">
            <button type="button" className="gd-icon-button" onClick={toggleTheme} title="Toggle theme"
              aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}>
              {theme === "light" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
            </button>
            <form action={logout} className="nlm-out">
              <button className="gd-icon-button" aria-label="Sign out" title="Sign out"><LogOut aria-hidden="true" /></button>
            </form>
          </div>
        </header>

        <div className="gd-stage-wrap">
          <Dock active={view} side select={select} items={ITEMS} />
          <main className="gd-stage">
            <div className="gd-stage-scroll">
              <header className="gd-view-head">
                <div>
                  <h1>{current.label}</h1>
                  <p>
                    {market && isMaster ? `${market} · ` : ""}
                    {current.description}
                    {rangeActive ? ` · ${rangeLabel}` : ""}
                  </p>
                </div>
              </header>

              <div className="gd-content" key={view}>
                {view === "overview" && (
                  <div className="gd-analytics">
                    <div className="nlm-kpis">
                      <ClickableMetric onClick={() => goToKpi("open")}>
                        <Metric title="Open tickets" icon={<ListChecks />} value={k.open}
                          detail={rangeActive ? `not yet closed · ${rangeLabel}` : "not yet closed"} tone="teal" />
                      </ClickableMetric>
                      <ClickableMetric onClick={() => goToKpi("closed", rangeActive ? activeRangeAsDates() : { from: todayStr(), to: todayStr() })}>
                        <Metric title={rangeActive ? "Closed in period" : "Closed today"} icon={<ShieldCheck />}
                          value={rangeActive ? k.closed_period : k.closed_today}
                          detail={rangeActive ? rangeLabel : "resolved so far today"} />
                      </ClickableMetric>
                      <ClickableMetric onClick={() => goToKpi("closed", rangeActive ? activeRangeAsDates() : { from: monthStartStr(), to: todayStr() })}>
                        <Metric title={rangeActive ? "vs previous period" : "Closed this month"} icon={<TrendingUp />}
                          value={rangeActive ? k.closed_period : k.closed_month}
                          change={`${(rangeActive ? periodDelta : delta) >= 0 ? "+" : "−"}${Math.abs(rangeActive ? periodDelta : delta)}`}
                          detail={rangeActive ? `vs ${k.prev_period_closed} previous period` : `vs ${k.closed_last_month} last month`} />
                      </ClickableMetric>
                      <ClickableMetric onClick={() => goToKpi("stale")}>
                        <Metric title="No update in 2+ weeks" icon={<Clock3 />} value={k.stale}
                          detail={rangeActive ? `open and quiet · ${rangeLabel}` : "open and quiet"} tone={k.stale > 0 ? "coral" : undefined} />
                      </ClickableMetric>
                      <ClickableMetric onClick={() => goToKpi("overdue")}>
                        <Metric title="Overdue" icon={<TriangleAlert />} value={k.overdue}
                          detail={rangeActive ? `past their due date · ${rangeLabel}` : "past their due date"} tone={k.overdue > 0 ? "coral" : undefined} />
                      </ClickableMetric>
                      <Metric title={rangeActive ? "Time worked (period)" : "Time worked this week"} icon={<Clock3 />}
                        value={k.hours_week} format="hours" detail={rangeActive ? rangeLabel : "logged on tickets"} />
                    </div>
                    <div className="gd-analytics-grid">
                      <Panel title="Ticket volume" subtitle={rangeActive ? rangeLabel : "Opened and closed, last 12 months"}><VolumeChart data={data.volume} /></Panel>
                      <Panel title="Tickets by type" subtitle={rangeActive ? rangeLabel : "All tickets in scope"}><Donut data={data.types} /></Panel>
                    </div>
                    <Panel title="Closed per day" subtitle={
                      rangeActive
                        ? (showAnalysts ? `${rangeLabel}, by analyst` : rangeLabel)
                        : (showAnalysts ? "Last 30 days, by analyst" : "Last 30 days")
                    }>
                      <DailyStacked analysts={data.daily.analysts} rows={data.daily.rows} />
                    </Panel>
                  </div>
                )}

                {view === "breakdown" && (
                  <div className="nlm-grid">
                    <Panel title="By type" subtitle={rangeActive ? rangeLabel : "End User Computer, Network, Broadcast…"}><HBar data={data.types} color={1} /></Panel>
                    {scoped && <Panel title="By market" subtitle={rangeActive ? rangeLabel : "Station / category"}><Donut data={data.markets} /></Panel>}
                    {showAnalysts && <Panel title="Open by analyst" subtitle={rangeActive ? rangeLabel : "Current ticket load · click a bar to see their tickets"}><HBar data={data.analystOpen} color={2} onBarClick={(name) => goToAnalyst(name, "open")} /></Panel>}
                    {showAnalysts && <Panel title={rangeActive ? "Closed (period) by analyst" : "Closed this month by analyst"} subtitle={rangeActive ? rangeLabel : "Click a bar to see their tickets"}><HBar data={data.analystMonth} color={0} onBarClick={(name) => goToAnalyst(name, "closed")} /></Panel>}
                  </div>
                )}

                {view === "tickets" && <TicketTable tickets={data.tickets} groupByMarket={scoped} initialQuery={ticketsQuery} initialStatus={ticketsStatus} initialRange={ticketsRange} />}
              </div>
            </div>
          </main>
          <Dock active={view} select={select} items={ITEMS} />
        </div>

        <footer className="gd-footer">
          <span>Synced {synced}</span>
        </footer>
      </div>
    </div>
  );
}
