import type { PaperFill } from "./paper-ledger.ts";

export function paperJournalCsv(symbol: string, fills: PaperFill[]): string {
  const cell = (v: string | number) => `"${String(v).replace(/"/g,'""')}"`;
  return ["symbol,time,side,quantity,price,fee_quote,order_id,order_type,fill_model,reference_price,slippage_bps,candle_volume,volume_participation_percent", ...fills.map(f => [symbol,f.time,f.side,f.quantity,f.price,f.fee || 0,f.orderId || "",f.kind || "",f.model || "",f.referencePrice ?? "",f.slippageBps ?? "",f.candleVolume ?? "",f.volumeParticipationPercent ?? ""].map(cell).join(","))].join("\n");
}
