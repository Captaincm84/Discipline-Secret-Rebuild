import { useEffect, useState } from "react";
import { runBacktest } from "@/lib/backtest";
import type { Candle } from "@/lib/candle";
import { EquityCurve } from "@/components/trading/EquityCurve";

type Strategy = "ema" | "rsi";
const money = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function SimpleBacktestPanel({ symbol, candles, loading = false }: { symbol: string; candles: Candle[]; loading?: boolean }) {
  const [strategy, setStrategy] = useState<Strategy>("ema");
  const [fast, setFast] = useState("10");
  const [slow, setSlow] = useState("20");
  const [rsiPeriod, setRsiPeriod] = useState("14");
  const [rsiBuyBelow, setRsiBuyBelow] = useState("30");
  const [rsiExitAbove, setRsiExitAbove] = useState("60");
  const [capital, setCapital] = useState("10000");
  const [result, setResult] = useState<ReturnType<typeof runBacktest> | null>(null);
  const [runLabel, setRunLabel] = useState("");
  const [error, setError] = useState("");
  const fastValue = Number(fast), slowValue = Number(slow), rsiPeriodValue = Number(rsiPeriod);
  const buyValue = Number(rsiBuyBelow), exitValue = Number(rsiExitAbove);
  const valid = strategy === "ema"
    ? Number.isInteger(fastValue) && Number.isInteger(slowValue) && fastValue >= 2 && slowValue > fastValue && slowValue <= 500
    : Number.isInteger(rsiPeriodValue) && rsiPeriodValue >= 2 && rsiPeriodValue <= 500 && buyValue > 0 && exitValue < 100 && buyValue < exitValue;
  const minimumHistory = Math.max(25, strategy === "ema" ? slowValue + 2 : rsiPeriodValue + 2);

  useEffect(() => { setResult(null); setRunLabel(""); setError(""); }, [symbol, candles]);

  function clearResult() { setResult(null); setRunLabel(""); setError(""); }
  function run() {
    try {
      const settings = strategy === "ema"
        ? { strategy, fast:fastValue, slow:slowValue, capital:Number(capital), feeBps:10, slippageBps:5, spreadBps:0 } as const
        : { strategy, fast:10, slow:20, rsiPeriod:rsiPeriodValue, rsiBuyBelow:buyValue, rsiExitAbove:exitValue, capital:Number(capital), feeBps:10, slippageBps:5, spreadBps:0 } as const;
      setResult(runBacktest(candles, settings));
      setRunLabel(strategy === "ema" ? `EMA crossover · Fast ${fastValue} / Slow ${slowValue}` : `RSI threshold · Period ${rsiPeriodValue} / Buy below ${buyValue} / Exit above ${exitValue}`);
      setError("");
    } catch (cause) { setResult(null); setRunLabel(""); setError(cause instanceof Error ? cause.message : "Backtest could not run."); }
  }

  return <div data-demo-interactive className="space-y-4">
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold">Historical strategy test · {symbol}</h2>
      <p className="mt-1 text-sm text-muted-foreground">Paper simulation only. Signals use closed candles and enter at the next candle open. Historical results do not predict future performance.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">Strategy<select aria-label="Backtest strategy" value={strategy} onChange={event=>{setStrategy(event.target.value as Strategy);clearResult();}} className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2"><option value="ema">EMA crossover · custom periods</option><option value="rsi">Custom strategy · RSI thresholds</option></select></label>
        {strategy === "ema" ? <>
          <label className="text-sm">Fast EMA<input type="number" min="2" max="499" step="1" value={fast} onChange={event=>{setFast(event.target.value);clearResult();}} className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2"/></label>
          <label className="text-sm">Slow EMA<input type="number" min={Math.max(3,fastValue+1)} max="500" step="1" value={slow} onChange={event=>{setSlow(event.target.value);clearResult();}} className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2"/></label>
        </> : <>
          <label className="text-sm">RSI period<input type="number" min="2" max="500" step="1" value={rsiPeriod} onChange={event=>{setRsiPeriod(event.target.value);clearResult();}} className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2"/></label>
          <label className="text-sm">Buy when RSI crosses below<input type="number" min="1" max="98" step="1" value={rsiBuyBelow} onChange={event=>{setRsiBuyBelow(event.target.value);clearResult();}} className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2"/></label>
          <label className="text-sm">Exit when RSI crosses above<input type="number" min={Math.max(2,buyValue+1)} max="99" step="1" value={rsiExitAbove} onChange={event=>{setRsiExitAbove(event.target.value);clearResult();}} className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2"/></label>
        </>}
        <label className="text-sm">Starting virtual cash<input type="number" min="1" step="1" value={capital} onChange={event=>{setCapital(event.target.value);clearResult();}} className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2"/></label>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{strategy === "ema" ? "Fast EMA must be smaller than Slow EMA. For example, 10 / 38 is valid." : "The strategy buys on a downward RSI threshold cross and exits on an upward cross."}</p>
      <button onClick={run} disabled={loading || !valid || candles.length < minimumHistory} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{loading ? "Loading candles…" : "Run backtest"}</button><span className="ml-3 text-xs text-muted-foreground">{candles.length} candles loaded · simulated only</span>{error&&<p role="alert" className="mt-2 text-sm text-loss">{error}</p>}
    </section>
    {result&&<section className="space-y-3 rounded-xl border border-border bg-card p-4"><div><h2 className="font-semibold">Results</h2><p className="mt-1 text-xs text-muted-foreground">{runLabel}</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[
      {label:"Final cash",value:money(result.finalCapital),color:"text-sky-400"},
      {label:"Return",value:`${result.returnPercent.toFixed(2)}%`,color:result.returnPercent<0?"text-loss":"text-profit"},
      {label:"Max drawdown",value:`${result.maxDrawdown.toFixed(2)}%`,color:result.maxDrawdown>0?"text-loss":"text-sky-400"},
      {label:"Win rate",value:`${result.winRate.toFixed(1)}%`,color:"text-sky-400"},
    ].map(item=><div key={item.label} className="rounded-lg border border-border bg-background/40 p-3"><p className="text-xs font-medium text-muted-foreground">{item.label}</p><p className={`mt-1 font-semibold tabular-nums ${item.color}`}>{item.value}</p></div>)}</div><p className="text-sm">{result.trades.length} completed simulated trades</p><EquityCurve points={result.equityCurve}/></section>}
  </div>;
}
