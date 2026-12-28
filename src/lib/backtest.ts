import type { Candle } from "./candle.ts";
import { emaCrossoverSignals, rsiThresholdSignals, type StrategyRules } from "./strategy-rules.ts";
import { tradeMetrics } from "./backtest-metrics.ts";

export type BacktestOptions = StrategyRules & { capital: number; feeBps: number; slippageBps: number; spreadBps?:number; strategy?: "ema" | "rsi"; rsiPeriod?: number; rsiBuyBelow?: number; rsiExitAbove?: number };
export type SimulatedTrade = { entryTime: string; exitTime: string; entry: number; exit: number; pnl: number; reason: "EMA exit" | "RSI exit" | "End of data" };
export function runBacktest(candles: Candle[], options: BacktestOptions) {
  const { capital, feeBps, slippageBps, spreadBps=0, strategy="ema" } = options;
  if (!Number.isFinite(capital) || capital <= 0 || ![feeBps,slippageBps,spreadBps].every(n => Number.isFinite(n) && n >= 0 && n < 1000)) throw Error("Enter positive capital and costs between 0 and 999 bps.");
  if (candles.some(c => ![c.open,c.close].every(n => Number.isFinite(n) && n > 0))) throw Error("Invalid candle prices.");
  if (strategy !== "ema" && strategy !== "rsi") throw Error("Choose a supported strategy.");
  const rsiPeriod = options.rsiPeriod ?? 14, rsiBuyBelow = options.rsiBuyBelow ?? 30, rsiExitAbove = options.rsiExitAbove ?? 60;
  if (strategy === "ema" && candles.length < options.slow+2) throw Error("More candles are needed for these EMA periods.");
  if (strategy === "rsi" && candles.length < rsiPeriod+2) throw Error("More candles are needed for this RSI period.");
  const signals = strategy === "ema" ? emaCrossoverSignals(candles, options) : rsiThresholdSignals(candles, { period:rsiPeriod, buyBelow:rsiBuyBelow, exitAbove:rsiExitAbove });
  const fee = feeBps/10000, slip = (slippageBps+spreadBps/2)/10000;
  const executionCosts={fees:0,slippage:0,spread:0};
  function recordCosts(rawPrice:number,units:number,executionPrice:number) {
    executionCosts.fees+=units*executionPrice*fee;
    executionCosts.slippage+=units*rawPrice*slippageBps/10000;
    executionCosts.spread+=units*rawPrice*spreadBps/20000;
  }
  let cash = capital, position: { units: number; cost: number; entry: number; time: string } | null = null;
  let peak = capital, maxDrawdown = 0;
  const trades: SimulatedTrade[] = [];
  const equityCurve: {time:string; equity:number}[] = [{time:candles[0].time,equity:capital}];
  const curveStep=Math.max(1,Math.ceil(candles.length/250));
  function closePosition(price: number, time: string, reason: SimulatedTrade["reason"]) {
    if (!position) return;
    const exit = price*(1-slip), proceeds = position.units*exit*(1-fee);
    recordCosts(price,position.units,exit);
    trades.push({entryTime:position.time,exitTime:time,entry:position.entry,exit,pnl:proceeds-position.cost,reason});
    cash += proceeds; position = null;
  }
  for (let i=1; i<candles.length; i++) {
    const candle = candles[i], signal = signals[i-1];
    // Signals use the previous close and execute at the next candle's open.
    if (signal === "Enter long" && !position) {
      const entry = candle.open*(1+slip), units = cash/(entry*(1+fee));
      recordCosts(candle.open,units,entry);
      position = {units,cost:cash,entry,time:candle.time}; cash = 0;
    } else if (signal === "Exit long" && position) closePosition(candle.open,candle.time,strategy === "ema" ? "EMA exit" : "RSI exit");
    const equity = cash + (position ? position.units*candle.close : 0);
    if (i%curveStep===0 && i<candles.length-1) equityCurve.push({time:candle.time,equity});
    peak = Math.max(peak,equity); maxDrawdown = Math.max(maxDrawdown,(peak-equity)/peak*100);
  }
  if (position) closePosition(candles.at(-1)!.close,candles.at(-1)!.time,"End of data");
  peak = Math.max(peak,cash); maxDrawdown = Math.max(maxDrawdown,(peak-cash)/peak*100);
  equityCurve.push({time:candles.at(-1)!.time,equity:cash});
  return { trades, equityCurve, executionCosts, metrics:tradeMetrics(trades), finalCapital:cash, returnPercent:(cash/capital-1)*100, maxDrawdown, winRate:trades.length ? trades.filter(t => t.pnl > 0).length/trades.length*100 : 0 };
}
