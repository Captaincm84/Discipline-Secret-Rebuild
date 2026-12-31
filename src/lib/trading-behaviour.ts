import {normalizeHintRules,matchesTrade,type HintRules,type HintKey} from "./hint-rules.ts";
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
export function tradingBehaviour(entries: JournalReportEntry[], source: "manual" | "mt5", options?:HintRules) {
  const rules=normalizeHintRules(options);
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
      const matches=(key:HintKey)=>{const rule=rules[key];return rule.enabled&&entryGap>=0&&entryGap<rule.minutes*60000&&matchesTrade(rule.previous,previous.e.trade.profit)&&matchesTrade(rule.current,current.e.trade.profit,previous.e.trade.profit);};
      if (matches("revenge")) revenge.add(current.e.trade.id);
      else if (matches("lossRecovery")) lossRecovery.add(current.e.trade.id);
      else if (matches("quick")) quick.add(current.e.trade.id);
    }
    if (symbol && Number.isFinite(quantity) && quantity > 0) {
      // Journal dates respect the selected reset time. Never share a baseline across days or symbols.
      const key = current.e.date + ":" + symbol;
      const prior = quantities.get(key);
      // Any reduction establishes the latest minimum, even if an older trade was smaller.
      const baseline = !prior || quantity < prior.previous ? quantity : prior.baseline;
      if (prior && rules.qtyExceed.enabled && matchesTrade(rules.qtyExceed.current,current.e.trade.profit,previous?.e.trade.profit) && matchesTrade(rules.qtyExceed.previous,previous?.e.trade.profit??0) && quantity > baseline) qtyExceed.add(current.e.trade.id);
      quantities.set(key,{baseline,previous:quantity});
    }
    while (current.stamp - timed[first].stamp > rules.overtrading.minutes * 60000) first++;
    if (rules.overtrading.enabled && i - first + 1 >= rules.overtrading.count && matchesTrade(rules.overtrading.current,current.e.trade.profit,previous?.e.trade.profit) && matchesTrade(rules.overtrading.previous,previous?.e.trade.profit??0)) {
      rapidOvertrading.add(current.e.trade.id);
      overtrading.add(current.e.trade.id);
    }
    const {session} = current.e.trade;
    const entryDay = source === "mt5" ? current.e.entryDay : current.e.entryDay || current.e.date;
    if (entryDay && ["London","New York","Tokyo"].includes(session)) {
      const key = entryDay + ":" + session, count = (sessionCounts.get(key) || 0) + 1;
      sessionCounts.set(key,count);
      if (rules.overtrading.enabled && count >= rules.overtrading.count && matchesTrade(rules.overtrading.current,current.e.trade.profit,previous?.e.trade.profit) && matchesTrade(rules.overtrading.previous,previous?.e.trade.profit??0)) overtrading.add(current.e.trade.id);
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
  const sessions = [...groups.values()].filter(g => rules.overtrading.enabled && g.trades >= rules.overtrading.count || g.losses >= SESSION_LOSS_LIMIT).sort((a,b) => b.day.localeCompare(a.day));
  return { quick, lossRecovery, revenge, overtrading, rapidOvertrading, qtyExceed, sessions };
}
