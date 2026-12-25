import { applyPaperFill, type PaperLedger, type PaperFill } from "./paper-ledger.ts";
import { checkPaperLimits, type PaperLimits } from "./paper-limits.ts";
import type { Candle } from "./market-scanner.ts";
import { withPaperCosts, zeroPaperCosts, type PaperCosts } from "./paper-costs.ts";

export type PaperLimitOrder = { id: string; side: "Buy" | "Sell"; kind?: "Limit" | "Stop"; quantity: number; limit: number; placedAfter: string; status: "Pending" | "Filled" | "Cancelled"; filledAt?: string;
  filledQuantity?:number; lastFillCandle?:string; lastIssue?:string };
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

export function checkLimitOrders(orders: PaperLimitOrder[], ledger: PaperLedger, candle: Candle, limits: PaperLimits, capital: number, portfolioGuard?: (ledger:PaperLedger,fill:PaperFill)=>void, model:PaperFillModel="Close", costs:PaperCosts=zeroPaperCosts,maxFillQuantity?:number) {
  if (maxFillQuantity!==undefined && (!Number.isFinite(maxFillQuantity) || maxFillQuantity<=0)) throw Error("Maximum fill quantity must be positive.");
  let next = ledger;
  const updated = orders.map(order => {
    const candleTime=Date.parse(candle.time), placed=Date.parse(order.placedAfter);
    if (order.status !== "Pending" || !Number.isFinite(candleTime) || !Number.isFinite(placed) || candleTime<=placed || (order.lastFillCandle && candleTime<=Date.parse(order.lastFillCandle))) return order;
    if (next.fills.length >= 1000) return order;
    const filled=order.filledQuantity || 0, remaining=order.quantity-filled;
    if (!Number.isFinite(remaining) || remaining<=0) return order;
    // A partially filled stop continues as a simulated market order.
    const price=order.kind==="Stop" && filled>0 ? (model==="Close"?candle.close:candle.open) : simulatedOrderPrice(order,candle,model);
    if (price===null) return order;
    try {
      const quantity=Math.min(remaining,maxFillQuantity ?? remaining);
      const fill = withPaperCosts({side:order.side,quantity,price,time:candle.time,orderId:order.id,kind:order.kind || "Limit",model},costs,order.kind==="Stop"?undefined:order.limit);
      checkPaperLimits(next,fill,capital,limits);
      portfolioGuard?.(next,fill);
      next = applyPaperFill(next,fill);
      const total=filled+quantity, complete=quantity===remaining || order.quantity-total<=order.quantity*1e-12;
      return {...order,filledQuantity:complete?order.quantity:total,lastFillCandle:candle.time,lastIssue:undefined,
        status:complete?"Filled" as const:"Pending" as const,filledAt:complete?candle.time:undefined};
    } catch(e) { return {...order,lastIssue:e instanceof Error?e.message:"Paper fill blocked."}; }
  });
  return {orders:updated,ledger:next};
}
