export type InsightEntry = {
  date: string; entryDay?: string; openedAt?: string; isSample?: boolean; strategy?: string;
  trade: { time: string; session: string; symbol: string; qty: string; profit: number; reason: string; exit?: string; exitTime?: string; exitPrice?: string };
};
export type InsightGroup = { label: string; count: number; days: number; winningDays: number; wins: number; net: number; average: number; sufficient: boolean };
const MIN_TRADES = 5, MIN_DAYS = 3;

function entryHour(entry: InsightEntry): number | null {
  if (entry.openedAt) {
    const date = new Date(entry.openedAt);
    return Number.isFinite(date.getTime()) ? date.getHours() : null;
  }
  const match = entry.trade.time?.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  if (Number(match[2]) > 59 || hour > 23 || (match[3] && (hour < 1 || hour > 12))) return null;
  if (match[3]) hour = hour % 12 + (match[3].toUpperCase() === "PM" ? 12 : 0);
  return hour;
}

export function journalInsights(entries: InsightEntry[], source: "manual" | "mt5") {
  type Bucket = { count: number; wins: number; net: number; days: Map<string, number> };
  const sessions = new Map<string, Bucket>(), hours = new Map<string, Bucket>(),
    quantities = new Map<string, Bucket>(), patterns = new Map<string, Bucket>();
  let count = 0;
  const add = (map: Map<string, Bucket>, key: string, day: string, profit: number) => {
    if (!key || !day) return;
    const bucket = map.get(key) || { count: 0, wins: 0, net: 0, days: new Map<string, number>() };
    bucket.count++; bucket.wins += Number(profit > 0); bucket.net += profit;
    bucket.days.set(day, (bucket.days.get(day) || 0) + profit); map.set(key, bucket);
  };
  for (const entry of entries) {
    const t = entry.trade;
    if (entry.isSample || !Number.isFinite(t.profit) || (source === "manual" && !t.exit && !t.exitTime && !t.exitPrice && !t.profit)) continue;
    const day = entry.entryDay || entry.date;
    if (!day) continue;
    count++;
    if (/^(London|New York|Tokyo)$/i.test(t.session?.trim())) add(sessions, t.session.trim(), day, t.profit);
    const hour = entryHour(entry);
    if (hour !== null) add(hours, String(hour).padStart(2,"0") + ":00–" + String((hour+1)%24).padStart(2,"0") + ":00", day, t.profit);
    const qty = Number(t.qty), symbol = t.symbol?.trim().toUpperCase();
    if (symbol && Number.isFinite(qty) && qty > 0) add(quantities, symbol + " · " + qty, day, t.profit);
    const strategy = entry.strategy?.trim() || t.reason?.trim();
    if (strategy) add(patterns, strategy, day, t.profit);
  }
  const rows = (map: Map<string, Bucket>): InsightGroup[] => [...map].map(([label, b]) => {
    const days = b.days.size, winningDays = [...b.days.values()].filter(n=>n>0).length;
    return { label, count: b.count, days, winningDays, wins: b.wins, net: b.net, average: b.net / b.count,
      sufficient: b.count >= MIN_TRADES && days >= MIN_DAYS };
  }).sort((a,b)=>b.net-a.net || b.count-a.count);
  return { count, sessions: rows(sessions), hours: rows(hours), quantities: rows(quantities), patterns: rows(patterns) };
}
