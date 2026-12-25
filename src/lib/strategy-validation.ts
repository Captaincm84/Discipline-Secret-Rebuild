import type { Candle } from "./market-scanner.ts";
import { runBacktest, type BacktestOptions } from "./backtest.ts";
import type { StrategyRules } from "./strategy-rules.ts";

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

export function selectWalkForward(candles: Candle[], costs: Pick<BacktestOptions,"capital"|"feeBps"|"slippageBps">, candidates: StrategyRules[] = [{fast:5,slow:10},{fast:8,slow:15},{fast:10,slow:20}]) {
  const start=Math.floor(candles.length/2), width=Math.floor((candles.length-start)/2);
  const eligible=candidates.filter(r=>Number.isInteger(r.fast) && Number.isInteger(r.slow) && r.fast>=2 && r.slow>r.fast && r.slow<=500 && width>=r.slow+2);
  if (!eligible.length) throw Error("Not enough candles for the candidate EMA periods.");
  return Array.from({length:2},(_,i)=>{
    const from=start+i*width, to=i===1 ? candles.length : from+width;
    const ranked=eligible.map(rules=>({rules,result:runBacktest(candles.slice(0,from),{...costs,...rules})}))
      .filter(r=>r.result.trades.length>0).sort((a,b)=>(b.result.returnPercent-b.result.maxDrawdown)-(a.result.returnPercent-a.result.maxDrawdown));
    const best=ranked[0];
    return {from:candles[from].time,to:candles[to-1].time,rules:best?.rules || null,
      trainingScore:best ? best.result.returnPercent-best.result.maxDrawdown : null,
      holdout:best ? runBacktest(candles.slice(from,to),{...costs,...best.rules}) : null};
  });
}
