import { analyzeChart } from "./chart-analysis.ts";
import type { Candle } from "./market-scanner.ts";

export const comparisonFrames = ["15m", "1h", "4h"] as const;
export type ComparisonFrame = typeof comparisonFrames[number];
export function compareTimeframes(data: Partial<Record<ComparisonFrame, Candle[]>>) {
  const frames = comparisonFrames.map(frame => ({ frame, trend: analyzeChart(data[frame] || []).trend }));
  const trends = frames.map(f => f.trend);
  const alignment = trends.every(t => t === "Uptrend") ? "Aligned up" : trends.every(t => t === "Downtrend") ? "Aligned down" : trends.includes("Insufficient data") ? "Incomplete" : "Mixed";
  return { frames, alignment };
}
