import { analyzeChart } from "./chart-analysis.ts";
import type { Candle } from "./market-scanner.ts";

export type StructureBreak = { time: string; direction: "Up" | "Down"; level: number; kind: "BOS" | "CHoCH" | "Break" };
export function findStructureBreaks(candles: Candle[]): StructureBreak[] {
  const swings = analyzeChart(candles).swings;
  const highs = swings.filter(s=>s.kind === "high"), lows = swings.filter(s=>s.kind === "low");
  const broken = new Set<string>(), breaks: StructureBreak[] = [];
  let hi=0, lo=0;
  for (let i=1;i<candles.length;i++) {
    // Only pivots confirmed before this candle may be broken by it.
    while (hi<highs.length && highs[hi].index+2<i) hi++;
    while (lo<lows.length && lows[lo].index+2<i) lo++;
    const up = hi ? highs[hi-1] : undefined, down = lo ? lows[lo-1] : undefined;
    let trend: "Up"|"Down"|"Mixed" = "Mixed";
    if (hi>=2 && lo>=2) {
      if (highs[hi-1].price>highs[hi-2].price && lows[lo-1].price>lows[lo-2].price) trend="Up";
      else if (highs[hi-1].price<highs[hi-2].price && lows[lo-1].price<lows[lo-2].price) trend="Down";
    }
    for (const [direction,pivot] of [["Up",up],["Down",down]] as const) {
      if (!pivot) continue;
      const key = `${direction}-${pivot.index}`;
      const crossed = direction === "Up" ? candles[i-1].close <= pivot.price && candles[i].close > pivot.price : candles[i-1].close >= pivot.price && candles[i].close < pivot.price;
      if (!crossed || broken.has(key)) continue;
      broken.add(key);
      breaks.push({time:candles[i].time,direction,level:pivot.price,kind:trend === "Mixed" ? "Break" : trend === direction ? "BOS" : "CHoCH"});
    }
  }
  return breaks;
}
