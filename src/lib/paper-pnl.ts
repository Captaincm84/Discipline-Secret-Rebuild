import type { PaperLedger } from "./paper-ledger.ts";

export function paperFillResults(ledger: PaperLedger) {
  let units=0, average=0, realized=0;
  const results: Array<number | null> = [];
  for (const fill of ledger.fills) {
    const change = (fill.side === "Buy" ? 1 : -1) * fill.quantity;
    const fee = fill.fee || 0;
    let profit: number | null = null;
    if (!units || Math.sign(units) === Math.sign(change)) {
      average = (Math.abs(units) * average + fill.quantity * fill.price + (Math.sign(change) * fee)) / (Math.abs(units) + fill.quantity);
    } else {
      const closed = Math.min(Math.abs(units), fill.quantity);
      profit = closed * (fill.price - average) * Math.sign(units) - fee * closed / fill.quantity;
      realized += profit;
      if (fill.quantity > Math.abs(units)) {
        const remaining = fill.quantity - Math.abs(units);
        average = fill.price + Math.sign(change) * fee / fill.quantity;
        if (remaining < 1e-10) average = 0;
      }
    }
    units += change;
    if (Math.abs(units) < 1e-10) { units = 0; average = 0; }
    results.push(profit);
  }
  return { units, average, realized, results };
}
export function paperPnl(ledger: PaperLedger, mark: number) {
  if (!Number.isFinite(mark) || mark<=0) throw Error("Invalid mark price.");
  const { units, average, realized } = paperFillResults(ledger);
  return { realized, unrealized: units * (mark - average), averageEntry: average };
}
