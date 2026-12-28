import type { Candle } from "./market-scanner.ts";
import { relativeStrengthIndex } from "./technical-indicators.ts";

export type StrategySignal = "Enter long" | "Exit long" | "Hold";
export type StrategyRules = { fast: number; slow: number };
export function emaCrossoverSignals(candles: Candle[], { fast, slow }: StrategyRules): StrategySignal[] {
  if (!Number.isInteger(fast) || !Number.isInteger(slow) || fast < 2 || slow <= fast || slow > 500) throw Error("Use whole EMA periods with 2 ≤ fast < slow ≤ 500.");
  let fastEma = 0, slowEma = 0;
  return candles.map((c,i) => {
    const prevFast = fastEma, prevSlow = slowEma;
    fastEma = i ? fastEma + 2/(fast+1)*(c.close-fastEma) : c.close;
    slowEma = i ? slowEma + 2/(slow+1)*(c.close-slowEma) : c.close;
    if (i < slow) return "Hold";
    if (prevFast <= prevSlow && fastEma > slowEma) return "Enter long";
    if (prevFast >= prevSlow && fastEma < slowEma) return "Exit long";
    return "Hold";
  });
}

export type RsiStrategyRules = { period: number; buyBelow: number; exitAbove: number };
export function rsiThresholdSignals(candles: Candle[], { period, buyBelow, exitAbove }: RsiStrategyRules): StrategySignal[] {
  if (!Number.isInteger(period) || period < 2 || period > 500 || !Number.isFinite(buyBelow) || !Number.isFinite(exitAbove) || buyBelow <= 0 || exitAbove >= 100 || buyBelow >= exitAbove) {
    throw Error("Use an RSI period from 2 to 500, with the buy level below the exit level (both from 1 to 99).");
  }
  const values = relativeStrengthIndex(candles.map(candle => candle.close), period);
  return values.map((value, index) => {
    const previous = values[index - 1];
    if (value === null || previous === null || previous === undefined) return "Hold";
    if (previous > buyBelow && value <= buyBelow) return "Enter long";
    if (previous < exitAbove && value >= exitAbove) return "Exit long";
    return "Hold";
  });
}

export function explainEmaSignal(candles: Candle[], rules: StrategyRules) {
  const signals = emaCrossoverSignals(candles,rules);
  let fastEma = 0, slowEma = 0;
  candles.forEach((c,i)=>{
    fastEma = i ? fastEma + 2/(rules.fast+1)*(c.close-fastEma) : c.close;
    slowEma = i ? slowEma + 2/(rules.slow+1)*(c.close-slowEma) : c.close;
  });
  const signal=signals.at(-1) || "Hold";
  const reason=candles.length<=rules.slow ? "Waiting for EMA warm-up." : signal === "Enter long" ? "Fast EMA crossed above slow EMA on the latest close." : signal === "Exit long" ? "Fast EMA crossed below slow EMA on the latest close." : "No new crossover on the latest close.";
  return {signal,fastEma,slowEma,reason};
}
