import type { Candle } from "./market-scanner.ts";
import { runBacktest, type BacktestOptions } from "./backtest.ts";

export function validateChronologically(candles: Candle[], options: BacktestOptions) {
  const split = Math.floor(candles.length*0.7);
  if (split < options.slow+2 || candles.length-split < options.slow+2) throw Error("Need enough candles for both 70% and 30% segments to warm up the slow EMA.");
  return { split, earlier: runBacktest(candles.slice(0,split), options), holdout: runBacktest(candles.slice(split), options) };
}
