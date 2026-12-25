import type { Candle } from "./market-scanner.ts";

export type Swing = { index: number; price: number; kind: "high" | "low" };
export type ChartAnalysis = { trend: "Uptrend" | "Downtrend" | "Mixed" | "Insufficient data"; swings: Swing[]; support: number[]; resistance: number[] };

// A pivot is confirmed only after two candles on each side have closed.
export function analyzeChart(candles: Candle[]): ChartAnalysis {
  const swings: Swing[] = [];
  for (let i=2; i<candles.length-2; i++) {
    const neighbors = [candles[i-2], candles[i-1], candles[i+1], candles[i+2]];
    if (neighbors.every(c => candles[i].high > c.high)) swings.push({ index: i, price: candles[i].high, kind: "high" });
    if (neighbors.every(c => candles[i].low < c.low)) swings.push({ index: i, price: candles[i].low, kind: "low" });
  }
  const highs = swings.filter(s => s.kind === "high"), lows = swings.filter(s => s.kind === "low");
  let trend: ChartAnalysis["trend"] = "Insufficient data";
  if (highs.length >= 2 && lows.length >= 2) {
    const higherHigh = highs.at(-1)!.price > highs.at(-2)!.price, higherLow = lows.at(-1)!.price > lows.at(-2)!.price;
    const lowerHigh = highs.at(-1)!.price < highs.at(-2)!.price, lowerLow = lows.at(-1)!.price < lows.at(-2)!.price;
    trend = higherHigh && higherLow ? "Uptrend" : lowerHigh && lowerLow ? "Downtrend" : "Mixed";
  }
  const last = candles.at(-1)?.close;
  const support = [...new Set(lows.slice(-8).map(s => s.price))].filter(p => last !== undefined && p <= last).sort((a,b) => b-a).slice(0,3);
  const resistance = [...new Set(highs.slice(-8).map(s => s.price))].filter(p => last !== undefined && p >= last).sort((a,b) => a-b).slice(0,3);
  return { trend, swings, support, resistance };
}
