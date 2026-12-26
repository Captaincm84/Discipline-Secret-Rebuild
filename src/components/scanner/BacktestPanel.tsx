import { useState } from "react";
import { findChartPatterns } from "@/lib/chart-patterns";
import { runBacktest, type BacktestOptions } from "@/lib/backtest";
import type { Candle } from "@/lib/market-scanner";
import { EquityCurve } from "./EquityCurve";
import { validateBreakouts } from "@/lib/setup-validation";
import { CurrencyConverter } from "./CurrencyConverter";
import { HistoricalCurrencyPanel } from "./HistoricalCurrencyPanel";

const fields: [keyof BacktestOptions, string][] = [["fast","Fast EMA period"],["slow","Slow EMA period"],["capital","Virtual capital"],["feeBps","Fee per side (bps)"],["slippageBps","Slippage per side (bps)"],["spreadBps","Full spread (bps)"]];

export function BacktestPanel({ symbol, candles }: { symbol: string; candles: Candle[] }) {
  const patterns = findChartPatterns(candles);
  const [settings, setSettings] = useState<Record<keyof BacktestOptions,string>>({fast:"10",slow:"20",capital:"10000",feeBps:"10",slippageBps:"5",spreadBps:"0"});
  const [result, setResult] = useState<ReturnType<typeof runBacktest> | null>(null);
  const [error, setError] = useState("");
  const [setupResult,setSetupResult]=useState<ReturnType<typeof validateBreakouts>|null>(null);
  const [setupError,setSetupError]=useState("");
  const [horizon,setHorizon]=useState("3");
  function validateSetup() {
    try { setSetupResult(validateBreakouts(candles,Number(horizon))); setSetupError(""); }
    catch(e) { setSetupResult(null); setSetupError(e instanceof Error?e.message:"Validation failed."); }
  }
  function simulate() {
    try {
      const options = Object.fromEntries(Object.entries(settings).map(([k,v]) => [k,v.trim() ? Number(v) : NaN])) as BacktestOptions;
      setResult(runBacktest(candles, options)); setError("");
    } catch (e) { setResult(null); setError(e instanceof Error ? e.message : "Simulation failed."); }
  }
  return <div className="grid gap-4">
    <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Chart Setup Validation · {symbol}</h2>
      <p className="text-sm text-muted-foreground">Compare non-overlapping trend breakout observations across chronological 70% / 30% segments. Returns use the close after the selected horizon.</p>
      <label className="block text-sm">Forward candles <input type="number" min="1" max="60" value={horizon} onChange={e=>{setHorizon(e.target.value);setSetupResult(null);}} className="rounded-md border border-border bg-background px-3 py-1"/></label>
      <button className="rounded-md bg-primary px-4 py-2 text-primary-foreground" onClick={validateSetup}>Validate breakout setup</button>
      {setupError && <p role="alert" className="text-loss text-sm">{setupError}</p>}
      {setupResult && <>
        {([["Earlier",setupResult.earlier],["Holdout",setupResult.holdout]] as const).map(([label,r])=><p key={label} className="text-sm">{label} · {r.signals} signals · Mean directional move {r.meanPercent===null?"—":r.meanPercent.toFixed(2)+"%"} · Positive {r.positivePercent===null?"—":r.positivePercent.toFixed(1)+"%"}</p>)}
        <p className="text-xs text-muted-foreground">Uses up to the last 10,000 candles. Small samples limit interpretation. This is a directional close observation, not a trade return simulation.</p>
      </>}
    </section>
    <section className="rounded-xl border border-border bg-card p-4 space-y-2">
      <h2 className="font-semibold">Chart Patterns · {symbol}</h2>
      {patterns.length ? patterns.map(p => <p key={p.name} className="text-sm">{p.name} · {p.status} · Neckline {p.neckline.toLocaleString(undefined,{maximumFractionDigits:6})}</p>) : <p className="text-sm text-muted-foreground">No recent double top or double bottom detected.</p>}
      <p className="text-xs text-muted-foreground">Uses confirmed swing pivots within 1% of each other. A close beyond the neckline marks a break.</p>
    </section>
    <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Strategy Rules · EMA Crossover</h2>
      <p className="text-sm text-muted-foreground">Long-only simulation. Enter after the fast EMA crosses above the slow EMA. Exit after it crosses below. Signals execute at the following candle open.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields.map(([key,label]) => <label key={key} className="text-sm space-y-1"><span className="block">{label}</span><input type="number" min="0" step="any" value={settings[key]} onChange={e => { setSettings(s => ({...s,[key]:e.target.value})); setResult(null); setError(""); }} className="w-full rounded-md border border-border bg-background px-3 py-2"/></label>)}</div>
      <button onClick={simulate} className="rounded-md bg-primary px-4 py-2 text-primary-foreground">Run backtest</button>
      {error && <p role="alert" className="text-sm text-loss">{error}</p>}
    </section>
    {result && <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Backtest Results</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{[["Final capital",result.finalCapital.toFixed(2)],["Return",`${result.returnPercent.toFixed(2)}%`],["Max drawdown",`${result.maxDrawdown.toFixed(2)}%`],["Win rate",`${result.winRate.toFixed(1)}%`]].map(([label,value]) => <div key={label} className="rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="font-semibold">{value}</p></div>)}</div>
      <p className="text-sm">{result.trades.length} simulated trades</p>
      <p className="text-sm">Estimated costs · Fees {result.executionCosts.fees.toFixed(2)} · Slippage {result.executionCosts.slippage.toFixed(2)} · Spread {result.executionCosts.spread.toFixed(2)}</p>
      <p className="text-xs text-muted-foreground">Full spread is split across entry and exit. Costs are in quote currency.</p>
      <div className="grid gap-2 sm:grid-cols-3">{[["Profit factor",result.metrics.profitFactor===null ? "No losing trades" : result.metrics.profitFactor.toFixed(2)],["Expectancy / trade",result.metrics.expectancy.toFixed(2)],["Average loss",result.metrics.averageLoss.toFixed(2)]].map(([label,value])=><div key={label} className="rounded-md border border-border p-3 text-sm"><p className="text-muted-foreground">{label}</p><p className="font-medium">{value}</p></div>)}</div>
      <EquityCurve points={result.equityCurve}/>
      {result.trades.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{["Entry time","Exit time","Entry","Exit","P&L","Reason"].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{result.trades.slice(-100).map((t,i) => <tr key={i} className="border-t border-border">{[t.entryTime,t.exitTime,t.entry.toFixed(4),t.exit.toFixed(4),t.pnl.toFixed(2),t.reason].map((v,j) => <td key={j} className="p-2 whitespace-nowrap">{v}</td>)}</tr>)}</tbody></table></div>}
      <p className="text-xs text-muted-foreground">Uses available virtual cash, fractional units and per-side costs. Open positions close at the final candle close. Drawdown uses candle-close equity. Results are in quote currency and do not predict future returns.</p>
    </section>}
    {result && <>
      <HistoricalCurrencyPanel points={result.equityCurve} initialFrom={symbol.endsWith("USDT")?"USDT":/^[A-Z]{6}$/.test(symbol)?symbol.slice(-3):""}/>
      <p className="text-xs text-muted-foreground">Convert final capital at a single reference or manual rate. Confirm the quote currency below. This is not historical currency-adjusted performance.</p>
      <CurrencyConverter amount={result.finalCapital} initialFrom={symbol.endsWith("USDT")?"USDT":/^[A-Z]{6}$/.test(symbol)?symbol.slice(-3):"USD"}/>
    </>}
  </div>;
}
