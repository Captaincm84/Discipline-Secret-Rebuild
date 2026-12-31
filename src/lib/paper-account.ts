import { applyPaperFill, createPaperLedger, type PaperFill, type PaperLedger } from "./paper-ledger.ts";
import { paperFillResults } from "./paper-pnl.ts";

export type PaperVenue = "OpenTick" | "Vembit";
export const PAPER_CAPITAL = 10000;

// Each existing symbol ledger starts at PAPER_CAPITAL. Combine its cash changes
// without changing or migrating any saved fills.
export function paperAccountCash(ledgers: Record<string, PaperLedger> | undefined, venue: PaperVenue) {
  return PAPER_CAPITAL + Object.entries(ledgers || {}).filter(([key])=>key.startsWith(venue + ":"))
    .reduce((sum, [, ledger])=>sum + ledger.cash - PAPER_CAPITAL, 0);
}

export function paperBuyingPower(ledgers:Record<string,PaperLedger>|undefined,key:string,price:number,marks:Record<string,number>={}){
  if(!Number.isFinite(price)||price<=0)return 0;
  const venue=key.split(":")[0] as PaperVenue;
  const shortValue=Object.entries(ledgers||{}).filter(([id,l])=>id.startsWith(venue+":")&&l.units<0)
    .reduce((sum,[id,l])=>sum+Math.abs(l.units)*(id===key?price:marks[id]||l.fills.at(-1)?.price||0),0);
  return Math.max(0,paperAccountCash(ledgers,venue)-2*shortValue);
}

export function applyAccountPaperFill(ledgers: Record<string, PaperLedger> | undefined, key: string, fill: PaperFill,
  marks: Record<string, number> = {}, options: { allowShort?: boolean } = {}) {
  const venue = key.split(":")[0] as PaperVenue;
  const ledger = ledgers?.[key] || createPaperLedger(PAPER_CAPITAL);
  const cash = paperAccountCash(ledgers, venue);
  const reducing = (ledger.units > 0 && fill.side === "Sell" && fill.quantity <= ledger.units) ||
    (ledger.units < 0 && fill.side === "Buy" && fill.quantity <= -ledger.units);
  if (!reducing && fill.quantity * fill.price + (fill.fee || 0) > paperBuyingPower(ledgers,key,fill.price,marks))
    throw Error("Insufficient shared paper buying power.");
  // Closing a short can realize a loss beyond available cash. Preserve the
  // resulting debit in the account instead of preventing a risk-reducing exit.
  const available = reducing && fill.side === "Buy" ? Math.max(cash, fill.quantity * fill.price + (fill.fee || 0)) : cash;
  const next = applyPaperFill({ ...ledger, cash: available }, fill, options);
  return { ...next, cash: ledger.cash + next.cash - available };
}
export function activePaperVenue(_ledgers: Record<string, PaperLedger> | undefined): PaperVenue {
  // OpenTick was the default working account. Keep prior Vembit records untouched.
  return "OpenTick";
}
export function paperAccountSummary(ledgers: Record<string, PaperLedger> | undefined, today: string) {
  const venue = activePaperVenue(ledgers);
  let todayPnl = 0, totalPnl = 0, closedTrades = 0;
  for (const [key, ledger] of Object.entries(ledgers || {})) {
    if (!key.startsWith(venue + ":")) continue;
    const { results } = paperFillResults(ledger);
    results.forEach((profit, index) => {
      if (profit === null) return;
      closedTrades++; totalPnl += profit;
      const stamp = new Date(ledger.fills[index].time);
      if (!Number.isFinite(stamp.getTime())) return;
      const day = `${stamp.getFullYear()}-${String(stamp.getMonth()+1).padStart(2,"0")}-${String(stamp.getDate()).padStart(2,"0")}`;
      if (day === today) todayPnl += profit;
    });
  }
  return { venue, todayPnl, totalPnl, closedTrades };
}
