import { applyPaperFill, type PaperLedger, type PaperFill } from "./paper-ledger.ts";
import { checkPaperLimits, type PaperLimits } from "./paper-limits.ts";
import type { Candle } from "./market-scanner.ts";

export type PaperLimitOrder = { id: string; side: "Buy" | "Sell"; kind?: "Limit" | "Stop"; quantity: number; limit: number; placedAfter: string; status: "Pending" | "Filled" | "Cancelled"; filledAt?: string };
export function checkLimitOrders(orders: PaperLimitOrder[], ledger: PaperLedger, candle: Candle, limits: PaperLimits, capital: number, portfolioGuard?: (ledger:PaperLedger,fill:PaperFill)=>void) {
  let next = ledger;
  const updated = orders.map(order => {
    if (order.status !== "Pending" || Date.parse(candle.time) <= Date.parse(order.placedAfter)) return order;
    if (next.fills.length >= 1000) return order;
    const triggered=order.kind === "Stop" ? (order.side === "Buy" ? candle.close >= order.limit : candle.close <= order.limit) : (order.side === "Buy" ? candle.close <= order.limit : candle.close >= order.limit);
    if (!triggered) return order;
    const fill = {side:order.side,quantity:order.quantity,price:candle.close,time:candle.time};
    try {
      checkPaperLimits(next,fill,capital,limits);
      portfolioGuard?.(next,fill);
      next = applyPaperFill(next,fill);
      return {...order,status:"Filled" as const,filledAt:candle.time};
    } catch { return order; }
  });
  return {orders:updated,ledger:next};
}
