import type { Candle } from "./market-scanner.ts";

export function detectCandlePatterns(candles: Candle[]): string[] {
  const c = candles.at(-1), prev = candles.at(-2);
  if (!c || c.high <= c.low) return [];
  const body = Math.abs(c.close-c.open), range = c.high-c.low;
  const lower = Math.min(c.open,c.close)-c.low, upper = c.high-Math.max(c.open,c.close);
  const patterns: string[] = [];
  if (body <= range*0.1) patterns.push("Doji");
  if (body > range*0.1 && lower >= body*2 && upper <= body*0.5) patterns.push("Hammer shape");
  if (body > range*0.1 && upper >= body*2 && lower <= body*0.5) patterns.push("Inverted hammer shape");
  if (prev && prev.close < prev.open && c.close > c.open && c.open <= prev.close && c.close >= prev.open) patterns.push("Bullish engulfing");
  if (prev && prev.close > prev.open && c.close < c.open && c.open >= prev.close && c.close <= prev.open) patterns.push("Bearish engulfing");
  return patterns;
}
