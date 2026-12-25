import type { Candle } from "./market-scanner.ts";
import { runBacktest, type BacktestOptions } from "./backtest.ts";

export function validateChronologically(candles: Candle[], options: BacktestOptions) {
  const split = Math.floor(candles.length*0.7);
  if (split < options.slow+2 || candles.length-split < options.slow+2) throw Error("Need enough candles for both 70% and 30% segments to warm up the slow EMA.");
  return { split, earlier: runBacktest(candles.slice(0,split), options), holdout: runBacktest(candles.slice(split), options) };
}

// Fixed parameters are evaluated on successive, non-overlapping future windows.
export function walkForward(candles: Candle[], options: BacktestOptions) {
  const start = Math.floor(candles.length/2), width = Math.floor((candles.length-start)/2);
  if (width < options.slow+2) throw Error("Need more candles for two out-of-sample windows.");
  return Array.from({length:2},(_,i) => {
    const from = start+i*width, to = i === 1 ? candles.length : from+width;
    const result = runBacktest(candles.slice(from,to),options);
    return { from:candles[from].time, to:candles[to-1].time, ...result };
  });
}
