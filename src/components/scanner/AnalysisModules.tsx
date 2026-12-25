import { useState } from "react";
import { detectCandlePatterns } from "@/lib/candle-patterns";
import { compareTimeframes, comparisonFrames, type ComparisonFrame } from "@/lib/timeframe-analysis";
import { calculatePaperRisk, type PaperRiskInput } from "@/lib/paper-risk";
import { cryptoSymbols, loadCryptoSymbol } from "@/lib/crypto-market-data";
import { parseMarketCsv, type Candle } from "@/lib/market-scanner";

const riskFields: [keyof PaperRiskInput, string][] = [["capital","Virtual capital"],["riskPercent","Risk %"],["entry","Entry price"],["stop","Stop price"],["quoteToAccount","Quote to account conversion"],["unitStep","Unit step"]];

export function AnalysisModules({ symbol, candles }: { symbol: string; candles: Candle[] }) {
  const patterns = detectCandlePatterns(candles);
  const [frames, setFrames] = useState<Partial<Record<ComparisonFrame, Candle[]>>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [risk, setRisk] = useState<Record<keyof PaperRiskInput, string>>({ capital:"100000", riskPercent:"0.5", entry:String(candles.at(-1)?.close || 100), stop:String((candles.at(-1)?.close || 100)*0.99), quoteToAccount:"1", unitStep:"1" });
  const comparison = compareTimeframes(frames);
  let riskResult: ReturnType<typeof calculatePaperRisk> | null = null;
  let riskError = "";
  try { riskResult = calculatePaperRisk(Object.fromEntries(Object.entries(risk).map(([k,v]) => [k,Number(v)])) as PaperRiskInput); }
  catch (e) { riskError = e instanceof Error ? e.message : "Invalid inputs."; }
  const crypto = cryptoSymbols.find(s => s === symbol);
  async function loadFrames() {
    if (!crypto) return;
    setBusy(true); setMessage("");
    try {
      const entries = await Promise.all(comparisonFrames.map(async frame => [frame, await loadCryptoSymbol(crypto, frame)] as const));
      setFrames(Object.fromEntries(entries));
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not load timeframes."); }
    finally { setBusy(false); }
  }
  async function importFrame(file: File, frame: ComparisonFrame) {
    try {
      const data = parseMarketCsv(await file.text()).get(symbol);
      if (!data || data.length < 5) throw Error(`CSV needs at least 5 candles for ${symbol}.`);
      setFrames(prev => ({ ...prev, [frame]: data })); setMessage("");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not read CSV."); }
  }
  return <div className="grid gap-4">
    <section className="rounded-xl border border-border bg-card p-4 space-y-2">
      <h2 className="font-semibold">Candlestick Patterns</h2>
      <p className="text-sm">Latest closed candle · {symbol}</p>
      <p className="text-sm text-muted-foreground">{patterns.join(" · ") || "No matching basic pattern"}</p>
      <p className="text-xs text-muted-foreground">Shape detection uses fixed rules. A pattern alone does not confirm a trade.</p>
    </section>
    <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Multi-Timeframe Analysis</h2>
      <p className="text-sm text-muted-foreground">Compare confirmed structure for {symbol} across 15m, 1h and 4h.</p>
      {crypto && <button disabled={busy} onClick={loadFrames} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60">{busy ? "Loading…" : "Load Binance timeframes"}</button>}
      <div className="flex flex-wrap gap-3">{comparison.frames.map(({frame,trend}) => <div key={frame} className="rounded-md border border-border p-3 space-y-1">
        <p className="font-medium">{frame} · {trend}</p>
        <label className="text-xs text-muted-foreground cursor-pointer">Upload {frame} CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={e => { const f=e.target.files?.[0]; if(f) void importFrame(f,frame); e.target.value=""; }}/></label>
      </div>)}</div>
      <p className="text-sm">Alignment · {comparison.alignment}</p>
      {message && <p role="alert" className="text-sm text-loss">{message}</p>}
      <p className="text-xs text-muted-foreground">For CSV imports, label each file with its actual timeframe. Use closed candles from the same symbol.</p>
    </section>
    <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Paper Risk Calculator</h2>
      <p className="text-sm text-muted-foreground">Virtual position sizing for illustration. Enter prices and currency conversion for your scenario.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{riskFields.map(([key,label]) => <label key={key} className="text-sm space-y-1"><span className="block">{label}</span><input type="number" min="0" step="any" value={risk[key]} onChange={e => setRisk(prev => ({...prev,[key]:e.target.value}))} className="w-full rounded-md border border-border bg-background px-3 py-2"/></label>)}</div>
      {riskResult ? <p className="text-sm" role="status">Risk budget {riskResult.riskBudget.toFixed(2)} · Units {riskResult.units.toLocaleString(undefined,{maximumFractionDigits:8})} · Estimated risk {riskResult.estimatedRisk.toFixed(2)}</p> : <p className="text-sm text-loss">{riskError}</p>}
      <p className="text-xs text-muted-foreground">Excludes fees, slippage, leverage and margin constraints. No orders are placed.</p>
    </section>
  </div>;
}
