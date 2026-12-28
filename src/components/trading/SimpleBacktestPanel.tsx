import { useState } from "react";
import { runBacktest } from "@/lib/backtest";
import type { Candle } from "@/lib/candle";
import { EquityCurve } from "@/components/trading/EquityCurve";

export function SimpleBacktestPanel({ symbol, candles }: { symbol: string; candles: Candle[] }) {
  const [fast, setFast] = useState("10");
  const [slow, setSlow] = useState("20");
  const [capital, setCapital] = useState("10000");
  const [result, setResult] = useState<ReturnType<typeof runBacktest> | null>(null);
  const [error, setError] = useState("");
  function run() {
    try { setResult(runBacktest(candles, { fast: Number(fast), slow: Number(slow), capital: Number(capital), feeBps: 10, slippageBps: 5, spreadBps: 0 })); setError(""); }
    catch (e) { setResult(null); setError(e instanceof Error ? e.message : "Backtest could not run."); }
  }
  return <div className="space-y-4">
    <section className="rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Historical strategy test · {symbol}</h2><p className="mt-1 text-sm text-muted-foreground">EMA crossover. Buy signals execute at the next candle open. Past simulation results do not predict future performance.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">{[["Fast EMA",fast,setFast],["Slow EMA",slow,setSlow],["Starting virtual cash",capital,setCapital]].map(([label,value,setter])=><label key={label as string} className="text-sm">{label as string}<input type="number" min="1" step="1" value={value as string} onChange={e=>(setter as (v:string)=>void)(e.target.value)} className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2"/></label>)}</div>
      <button onClick={run} disabled={candles.length < 25} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Run backtest</button><span className="ml-3 text-xs text-muted-foreground">{candles.length} candles loaded · simulated only</span>{error&&<p role="alert" className="mt-2 text-sm text-loss">{error}</p>}
    </section>
    {result&&<section className="space-y-3 rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Results</h2><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Final cash",result.finalCapital.toFixed(2)],["Return",`${result.returnPercent.toFixed(2)}%`],["Max drawdown",`${result.maxDrawdown.toFixed(2)}%`],["Win rate",`${result.winRate.toFixed(1)}%`]].map(([label,value])=><div key={label} className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div><p className="text-sm">{result.trades.length} completed simulated trades</p><EquityCurve points={result.equityCurve}/></section>}
  </div>;
}
