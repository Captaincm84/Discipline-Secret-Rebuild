import type { PaperLedger } from "./paper-ledger.ts";

export function paperPnl(ledger: PaperLedger, mark: number) {
  if (!Number.isFinite(mark) || mark<=0) throw Error("Invalid mark price.");
  let units=0, cost=0, realized=0;
  for (const fill of ledger.fills) {
    if (fill.side === "Buy") { units+=fill.quantity; cost+=fill.quantity*fill.price+(fill.fee || 0); }
    else if (units>0) {
      const sold=Math.min(units,fill.quantity), average=cost/units;
      realized+=sold*(fill.price-average)-(fill.fee || 0); cost-=sold*average; units-=sold;
      if (units<1e-10) { units=0; cost=0; }
    }
  }
  return {realized,unrealized:units*mark-cost,averageEntry:units ? cost/units : 0};
}
