import type { PreviewInputs } from "./decision-preview.ts";
import type { StrategyRules } from "./strategy-rules.ts";

export type DecisionRecord = {
  id: string; symbol: string; savedAt: string; candleTime: string; decision: string;
  reviews: { name: string; detail: string; pass: boolean }[];
  inputs: PreviewInputs; rules: StrategyRules; quantity: number;
  referencePrice?:number; intervalMs?:number;
};
export function decisionJournalCsv(records: DecisionRecord[]) {
  const cell = (value: string) => `"${value.replace(/"/g,'""')}"`;
  return ["saved_at,symbol,candle_time,decision,reviews,quantity,stop_price,fee_bps,spread_bps,slippage_bps,gap_bps", ...records.map(r=>[
    r.savedAt,r.symbol,r.candleTime,r.decision,r.reviews.map(v=>`${v.name}: ${v.detail}`).join(" | "),
    String(r.quantity ?? ""),String(r.inputs?.stopPrice ?? ""),String(r.inputs?.riskCosts?.feeBps ?? ""),
    String(r.inputs?.riskCosts?.spreadBps ?? ""),String(r.inputs?.riskCosts?.slippageBps ?? ""),String(r.inputs?.riskCosts?.gapBps ?? "")
  ].map(cell).join(","))].join("\n");
}
