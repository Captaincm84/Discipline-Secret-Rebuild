export type PaperFill = { side: "Buy" | "Sell"; quantity: number; price: number; time: string };
export type PaperLedger = { cash: number; units: number; fills: PaperFill[] };
export function createPaperLedger(capital: number): PaperLedger {
  if (!Number.isFinite(capital) || capital <= 0) throw Error("Virtual capital must be positive.");
  return { cash: capital, units: 0, fills: [] };
}
export function applyPaperFill(ledger: PaperLedger, fill: PaperFill): PaperLedger {
  const { quantity, price, side } = fill;
  if (![quantity,price].every(n => Number.isFinite(n) && n > 0) || !["Buy","Sell"].includes(side)) throw Error("Invalid simulated fill.");
  if (side === "Buy" && quantity*price > ledger.cash) throw Error("Insufficient virtual cash.");
  if (side === "Sell" && quantity > ledger.units) throw Error("Insufficient virtual units.");
  return { cash: ledger.cash + (side === "Buy" ? -1 : 1)*quantity*price,
    units: ledger.units + (side === "Buy" ? 1 : -1)*quantity, fills: [...ledger.fills,fill] };
}
