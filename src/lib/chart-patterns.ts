import { analyzeChart } from "./chart-analysis.ts";
import type { Candle } from "./market-scanner.ts";

export type ChartPattern = { name: "Double top" | "Double bottom"; neckline: number; status: "Candidate" | "Break confirmed" };
export function findChartPatterns(candles: Candle[], tolerance = 0.01): ChartPattern[] {
  if (candles.length < 10 || tolerance <= 0) return [];
  const { swings } = analyzeChart(candles);
  const found: ChartPattern[] = [];
  for (const kind of ["high", "low"] as const) {
    const points = swings.filter(s => s.kind === kind);
    const a = points.at(-2), b = points.at(-1);
    if (!a || !b || b.index-a.index < 4 || Math.abs(a.price-b.price)/a.price > tolerance) continue;
    const middle = swings.filter(s => s.kind !== kind && s.index > a.index && s.index < b.index);
    if (!middle.length) continue;
    const neckline = kind === "high" ? Math.min(...middle.map(s => s.price)) : Math.max(...middle.map(s => s.price));
    const last = candles.at(-1)!.close;
    found.push({ name: kind === "high" ? "Double top" : "Double bottom", neckline,
      status: (kind === "high" ? last < neckline : last > neckline) ? "Break confirmed" : "Candidate" });
  }
  return found;
}
