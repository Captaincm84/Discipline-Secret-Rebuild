import { applyPaperFill, type PaperLedger } from "./paper-ledger.ts";
import { checkPaperLimits, type PaperLimits } from "./paper-limits.ts";
import type { Candle } from "./market-scanner.ts";

export function previewPaperBuy(ledger: PaperLedger, candle: Candle, quantity: number, limits: PaperLimits) {
  const equity=ledger.cash+ledger.units*candle.close;
  const exposure=equity > 0 ? ledger.units*candle.close/equity*100 : 0;
  try {
    const fill={side:"Buy" as const,quantity,price:candle.close,time:candle.time};
    applyPaperFill(ledger,fill);
    checkPaperLimits(ledger,fill,10000,limits);
    return {pass:true,detail:"Within paper cash and exposure limits",equity,exposure};
  } catch(e) { return {pass:false,detail:e instanceof Error ? e.message : "Invalid paper position",equity,exposure}; }
}
