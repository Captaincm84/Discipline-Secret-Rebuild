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
  return ["saved_at,symbol,candle_time,decision,reviews", ...records.map(r=>[r.savedAt,r.symbol,r.candleTime,r.decision,r.reviews.map(v=>`${v.name}: ${v.detail}`).join(" | ")].map(cell).join(","))].join("\n");
}
