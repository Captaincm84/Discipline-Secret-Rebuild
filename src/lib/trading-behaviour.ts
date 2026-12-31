import type { JournalReportEntry } from "./journal-report";
export const QUICK_TRADE_MINUTES = 10;
export const LOSS_RECOVERY_MINUTES = 10;
export const REVENGE_MINUTES = 5;
export const OVERTRADING_MINUTES = 15;
export const OVERTRADING_TRADE_LIMIT = 3;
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
  const timed = entries.map(e => {
    const stamp = source === "mt5" ? Date.parse(e.openedAt || "") : manualTime(e.date, e.trade.time);
    let closed = source === "mt5" ? Date.parse(e.closedAt || "") : manualTime(e.date, e.trade.exitTime || "");
    if (source === "manual" && Number.isFinite(closed) && closed < stamp) {
      const nextDay = new Date(closed); nextDay.setDate(nextDay.getDate() + 1); closed = nextDay.getTime();
    }
    return { e, stamp, closed };
  })
    .filter(x => Number.isFinite(x.stamp)).sort((a,b) => a.stamp - b.stamp);
  const quick = new Set<number>(), lossRecovery = new Set<number>(), revenge = new Set<number>(), overtrading = new Set<number>(), rapidOvertrading = new Set<number>(), qtyExceed = new Set<number>();
  const sessionCounts = new Map<string,number>();
  const quantities = new Map<string,{baseline:number;previous:number}>();
  let first = 0;
  for (let i = 0; i < timed.length; i++) {
    const current = timed[i], previous = timed[i - 1];
    const symbol = current.e.trade.symbol?.trim().toUpperCase();
    const quantity = Number(current.e.trade.qty);
    if (previous) {
      const entryGap = current.stamp - previous.stamp;
      const bothLost = previous.e.trade.profit < 0 && current.e.trade.profit < 0;
      const previousLoss = Math.abs(previous.e.trade.profit), currentLoss = Math.abs(current.e.trade.profit);
      if (bothLost && entryGap >= 0 && entryGap < REVENGE_MINUTES * 60000 && currentLoss > previousLoss) revenge.add(current.e.trade.id);
      else if (bothLost && entryGap >= 0 && entryGap < LOSS_RECOVERY_MINUTES * 60000) lossRecovery.add(current.e.trade.id);
      else if (previous.e.trade.profit > 0 && current.e.trade.profit < 0 && entryGap >= 0 && entryGap < QUICK_TRADE_MINUTES * 60000) quick.add(current.e.trade.id);
    }
    if (symbol && Number.isFinite(quantity) && quantity > 0) {
      // Journal dates respect the selected reset time. Never share a baseline across days or symbols.
      const key = current.e.date + ":" + symbol;
      const prior = quantities.get(key);
      // Any reduction establishes the latest minimum, even if an older trade was smaller.
      const baseline = !prior || quantity < prior.previous ? quantity : prior.baseline;
      if (prior && current.e.trade.profit < 0 && quantity > baseline) qtyExceed.add(current.e.trade.id);
      quantities.set(key,{baseline,previous:quantity});
    }
    while (current.stamp - timed[first].stamp > OVERTRADING_MINUTES * 60000) first++;
    if (i - first + 1 >= OVERTRADING_TRADE_LIMIT) {
      rapidOvertrading.add(current.e.trade.id);
      overtrading.add(current.e.trade.id);
    }
    const {session} = current.e.trade;
    const entryDay = source === "mt5" ? current.e.entryDay : current.e.entryDay || current.e.date;
    if (entryDay && ["London","New York","Tokyo"].includes(session)) {
      const key = entryDay + ":" + session, count = (sessionCounts.get(key) || 0) + 1;
      sessionCounts.set(key,count);
      if (count >= SESSION_TRADE_LIMIT) overtrading.add(current.e.trade.id);
    }
  }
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
  return { quick, lossRecovery, revenge, overtrading, rapidOvertrading, qtyExceed, sessions };
}
