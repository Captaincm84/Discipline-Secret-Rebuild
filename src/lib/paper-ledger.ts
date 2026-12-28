export type PaperFill = { side: "Buy" | "Sell"; quantity: number; price: number; time: string; fee?:number;
  orderId?:string; kind?:"Manual"|"Limit"|"Stop"; model?:"Close"|"Candle range"; referencePrice?:number; slippageBps?:number;
  candleVolume?:number; volumeParticipationPercent?:number };
export type PaperLedger = { cash: number; units: number; fills: PaperFill[] };
export function createPaperLedger(capital: number): PaperLedger {
  if (!Number.isFinite(capital) || capital <= 0) throw Error("Virtual capital must be positive.");
  return { cash: capital, units: 0, fills: [] };
}
export function applyPaperFill(ledger: PaperLedger, fill: PaperFill, options: { allowShort?: boolean } = {}): PaperLedger {
  const { quantity, price, side } = fill;
  const fee=fill.fee ?? 0;
  if (!Number.isFinite(fee) || fee<0 || (side==="Sell" && fee>quantity*price)) throw Error("Invalid simulated fee.");
  if (![quantity,price].every(n => Number.isFinite(n) && n > 0) || !["Buy","Sell"].includes(side)) throw Error("Invalid simulated fill.");
  if (side === "Buy" && quantity*price+fee > ledger.cash) throw Error("Insufficient virtual cash.");
  if (side === "Sell" && quantity > ledger.units && !options.allowShort) throw Error("Insufficient virtual units.");
  if (side === "Sell" && options.allowShort && quantity > Math.max(0, ledger.units)) {
    const shortAfter = Math.max(0, quantity - ledger.units);
    const equity = ledger.cash + ledger.units * price - fee;
    if (shortAfter * price > equity) throw Error("Insufficient virtual equity for this short position.");
  }
  return { cash: ledger.cash + (side === "Buy" ? -1 : 1)*quantity*price-fee,
    units: ledger.units + (side === "Buy" ? 1 : -1)*quantity, fills: [...ledger.fills,fill] };
}
