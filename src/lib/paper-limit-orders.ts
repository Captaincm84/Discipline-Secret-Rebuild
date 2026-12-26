import { applyPaperFill, type PaperLedger, type PaperFill } from "./paper-ledger.ts";
import { checkPaperLimits, type PaperLimits } from "./paper-limits.ts";
import type { Candle } from "./market-scanner.ts";
import { withPaperCosts, zeroPaperCosts, type PaperCosts } from "./paper-costs.ts";

export type PaperLimitOrder = { id: string; side: "Buy" | "Sell"; kind?: "Limit" | "Stop"; quantity: number; limit: number; placedAfter: string; status: "Pending" | "Filled" | "Cancelled"; filledAt?: string;
  filledQuantity?:number; lastFillCandle?:string; lastIssue?:string };
export type PaperFillModel = "Close" | "Candle range";

export function candleVolumeCap(volume:number,participationPercent:number) {
  if (!Number.isFinite(volume) || volume<0 || !Number.isFinite(participationPercent) || participationPercent<=0 || participationPercent>100)
    throw Error("Enter valid candle volume and participation from 0 to 100 percent.");
  return volume*participationPercent/100;
}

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

export function checkLimitOrders(orders: PaperLimitOrder[], ledger: PaperLedger, candle: Candle, limits: PaperLimits, capital: number, portfolioGuard?: (ledger:PaperLedger,fill:PaperFill)=>void, model:PaperFillModel="Close", costs:PaperCosts=zeroPaperCosts,maxFillQuantity?:number,maxVolumeQuantity?:number,volumeParticipationPercent?:number) {
  if (maxFillQuantity!==undefined && (!Number.isFinite(maxFillQuantity) || maxFillQuantity<=0)) throw Error("Maximum fill quantity must be positive.");
  if (maxVolumeQuantity!==undefined && (!Number.isFinite(maxVolumeQuantity) || maxVolumeQuantity<0)) throw Error("Candle volume capacity must be zero or positive.");
  if (volumeParticipationPercent!==undefined && (!Number.isFinite(volumeParticipationPercent) || volumeParticipationPercent<=0 || volumeParticipationPercent>100)) throw Error("Volume participation must be over zero and at most 100 percent.");
  let next = ledger;
  let remainingVolume=maxVolumeQuantity;
  const updated = orders.map(order => {
    const candleTime=Date.parse(candle.time), placed=Date.parse(order.placedAfter);
    if (order.status !== "Pending" || !Number.isFinite(candleTime) || !Number.isFinite(placed) || candleTime<=placed || (order.lastFillCandle && candleTime<=Date.parse(order.lastFillCandle))) return order;
    if (next.fills.length >= 1000) return order;
    const filled=order.filledQuantity || 0, remaining=order.quantity-filled;
    if (!Number.isFinite(remaining) || remaining<=0) return order;
    // A partially filled stop continues as a simulated market order.
    const price=order.kind==="Stop" && filled>0 ? (model==="Close"?candle.close:candle.open) : simulatedOrderPrice(order,candle,model);
    if (price===null) return order;
    if (remainingVolume===0) return {...order,lastIssue:"No candle volume remains under the liquidity cap."};
    try {
      const quantity=Math.min(remaining,maxFillQuantity ?? remaining,remainingVolume ?? remaining);
      const fill = withPaperCosts({side:order.side,quantity,price,time:candle.time,orderId:order.id,kind:order.kind || "Limit",model,
        ...(remainingVolume!==undefined?{candleVolume:candle.volume,volumeParticipationPercent}:{})},costs,order.kind==="Stop"?undefined:order.limit);
      checkPaperLimits(next,fill,capital,limits);
      portfolioGuard?.(next,fill);
      next = applyPaperFill(next,fill);
      if (remainingVolume!==undefined) remainingVolume=Math.max(0,remainingVolume-quantity);
      const total=filled+quantity, complete=quantity===remaining || order.quantity-total<=order.quantity*1e-12;
      return {...order,filledQuantity:complete?order.quantity:total,lastFillCandle:candle.time,lastIssue:undefined,
        status:complete?"Filled" as const:"Pending" as const,filledAt:complete?candle.time:undefined};
    } catch(e) { return {...order,lastIssue:e instanceof Error?e.message:"Paper fill blocked."}; }
  });
  return {orders:updated,ledger:next};
}
