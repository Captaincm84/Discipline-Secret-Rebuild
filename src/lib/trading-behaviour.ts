import type { JournalReportEntry } from "./journal-report";
export const QUICK_TRADE_MINUTES = 5;
export const SESSION_TRADE_LIMIT = 3;
export const SESSION_LOSS_LIMIT = 3;
function manualTime(date: string, time: string): number {
  const m = time.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return NaN;
  let h = Number(m[1]); const mins = Number(m[2]); const sec = Number(m[3] || 0);
  if (m[4]) { if (h < 1 || h > 12) return NaN; h = h % 12 + (m[4].toUpperCase() === "PM" ? 12 : 0); }
  if (h > 23 || mins > 59 || sec > 59) return NaN;
  return new Date(`${date}T${String(h).padStart(2,"0")}:${m[2]}:${String(sec).padStart(2,"0")}`).getTime();
}
export function tradingBehaviour(entries: JournalReportEntry[], source: "manual" | "mt5") {
  const timed = entries.map(e => ({ e, stamp: source === "mt5" ? Date.parse(e.openedAt || "") : manualTime(e.date, e.trade.time) }))
    .filter(x => Number.isFinite(x.stamp)).sort((a,b) => a.stamp - b.stamp);
  const quick = new Set<number>(), overtrading = new Set<number>(), qtyExceed = new Set<number>();
  let first = 0;
  for (let i = 0; i < timed.length; i++) {
    if (i && timed[i].stamp - timed[i-1].stamp <= QUICK_TRADE_MINUTES * 60000) quick.add(timed[i].e.trade.id);
    while (timed[i].stamp - timed[first].stamp > 60 * 60000) first++;
    if (i - first + 1 >= 4) overtrading.add(timed[i].e.trade.id);
  }
  // The requested quantity review hint is triggered by a realized loss.
  for (const { trade } of entries) if (trade.profit < 0 && Number(trade.qty) > 0) qtyExceed.add(trade.id);
  const groups = new Map<string, { session: string; day: string; trades: number; losses: number; loss: number; ids: number[] }>();
  for (const e of entries) {
    if (!["London","New York","Tokyo"].includes(e.trade.session)) continue;
    if (source === "mt5" && !e.entryDay) continue;
    const day = e.entryDay || e.date, key = day + ":" + e.trade.session;
    const g = groups.get(key) || { session: e.trade.session, day, trades: 0, losses: 0, loss: 0, ids: [] };
    g.trades++; g.ids.push(e.trade.id);
    if (e.trade.profit < 0) { g.losses++; g.loss += Math.abs(e.trade.profit); }
    groups.set(key, g);
  }
  const sessions = [...groups.values()].filter(g => g.trades >= SESSION_TRADE_LIMIT || g.losses >= SESSION_LOSS_LIMIT).sort((a,b) => b.day.localeCompare(a.day));
  return { quick, overtrading, qtyExceed, sessions };
}
