import { applyPaperFill, type PaperLedger, type PaperFill } from "./paper-ledger.ts";
import { checkPaperLimits, type PaperLimits } from "./paper-limits.ts";
import type { Candle } from "./market-scanner.ts";
import { withPaperCosts, zeroPaperCosts, type PaperCosts } from "./paper-costs.ts";

export type PaperLimitOrder = { id: string; side: "Buy" | "Sell"; kind?: "Limit" | "Stop"; quantity: number; limit: number; placedAfter: string; status: "Pending" | "Filled" | "Cancelled"; filledAt?: string };
export type PaperFillModel = "Close" | "Candle range";

export function simulatedOrderPrice(order:PaperLimitOrder,candle:Candle,model:PaperFillModel):number|null {
  const stop=order.kind==="Stop", buy=order.side==="Buy", level=order.limit;
  if (model==="Close") {
    const hit=stop?(buy?candle.close>=level:candle.close<=level):(buy?candle.close<=level:candle.close>=level);
    return hit?candle.close:null;
  }
  const hit=stop?(buy?candle.high>=level:candle.low<=level):(buy?candle.low<=level:candle.high>=level);
  if (!hit) return null;
  // Opening gaps use the open when it is better for a limit or worse for a stop.
  return stop?(buy?Math.max(candle.open,level):Math.min(candle.open,level)):
    (buy?Math.min(candle.open,level):Math.max(candle.open,level));
}

export function checkLimitOrders(orders: PaperLimitOrder[], ledger: PaperLedger, candle: Candle, limits: PaperLimits, capital: number, portfolioGuard?: (ledger:PaperLedger,fill:PaperFill)=>void, model:PaperFillModel="Close", costs:PaperCosts=zeroPaperCosts) {
  let next = ledger;
  const updated = orders.map(order => {
    if (order.status !== "Pending" || Date.parse(candle.time) <= Date.parse(order.placedAfter)) return order;
    if (next.fills.length >= 1000) return order;
    const price=simulatedOrderPrice(order,candle,model);
    if (price===null) return order;
    try {
      const fill = withPaperCosts({side:order.side,quantity:order.quantity,price,time:candle.time},costs,order.kind==="Stop"?undefined:order.limit);
      checkPaperLimits(next,fill,capital,limits);
      portfolioGuard?.(next,fill);
      next = applyPaperFill(next,fill);
      return {...order,status:"Filled" as const,filledAt:candle.time};
    } catch { return order; }
  });
  return {orders:updated,ledger:next};
}
