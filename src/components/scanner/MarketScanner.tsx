import { useEffect, useState } from "react";
import { parseMarketCsv, sampleMarketCsv, scanCandles, type Candle, type ScanResult } from "@/lib/market-scanner";
import { loadCryptoCandles, loadCryptoHistory, marketIntervals, type MarketInterval } from "@/lib/crypto-market-data";
import { ChartAnalysisPanel } from "./ChartAnalysisPanel";
import { AnalysisModules } from "./AnalysisModules";
import { BacktestPanel } from "./BacktestPanel";
import { ResearchModules } from "./ResearchModules";
import { PaperLimitOrders } from "./PaperLimitOrders";
import { DataFreshness } from "./DataFreshness";
import { DecisionPanel } from "./DecisionPanel";
import { PortfolioRiskPanel } from "./PortfolioRiskPanel";
import { SavedDatasets } from "./SavedDatasets";
import { SystemOverview } from "./SystemOverview";
import { MarketSyncMonitor, type Report } from "./MarketSyncMonitor";
import { DailyMarketReports } from "./DailyMarketReports";
import { OfficialMarketNews } from "./OfficialMarketNews";
import { CurrencyConverter } from "./CurrencyConverter";
import { readMarketCsvFile } from "@/lib/market-csv";

export function MarketScanner() {
  const [results, setResults] = useState<ScanResult[]>([]);
  const [message, setMessage] = useState("Load a CSV or explore synthetic demo candles.");
  const [error, setError] = useState("");
  const [interval, setInterval] = useState<MarketInterval>("1h");
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState<Map<string, Candle[]>>(new Map());
  const [selected, setSelected] = useState("");
  const [loadedInterval,setLoadedInterval] = useState<MarketInterval | null>(null);
  const [autoRefresh,setAutoRefresh] = useState(false);
  const [refreshError,setRefreshError] = useState("");
  const [syncReport,setSyncReport]=useState<Report|null>(null);
  useEffect(() => {
    if (!autoRefresh || !loadedInterval) return;
    const controller = new AbortController();
    let running = false;
    const refresh = async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        const data = await loadCryptoCandles(loadedInterval,controller.signal);
        if (controller.signal.aborted) return;
        const combined=new Map(groups);
        for(const [symbol,rows] of data) {
          const byTime=new Map((combined.get(symbol)||[]).map(c=>[Date.parse(c.time),c]));
          for(const candle of rows)byTime.set(Date.parse(candle.time),candle);
          combined.set(symbol,[...byTime.values()].sort((a,b)=>Date.parse(a.time)-Date.parse(b.time)).slice(-10000));
        }
        const ranked = [...combined].map(([symbol,rows])=>scanCandles(symbol,rows)).filter((r): r is ScanResult=>r!==null).sort((a,b)=>b.score-a.score);
        setGroups(combined); setResults(ranked); setRefreshError("");
      } catch (e) { if (!controller.signal.aborted) setRefreshError(e instanceof Error ? e.message : "Refresh failed."); }
      finally { running=false; }
    };
    const timer=window.setInterval(()=>void refresh(),60000);
    return ()=>{ controller.abort(); window.clearInterval(timer); };
  },[autoRefresh,loadedInterval,groups]);
  function useCandles(data: Map<string, Candle[]>) {
    const ranked = [...data].map(([symbol, rows]) => scanCandles(symbol, rows)).filter((r): r is ScanResult => r !== null).sort((a,b) => b.score-a.score);
    setGroups(data); setResults(ranked); setSelected(ranked[0]?.symbol || "");
    return ranked;
  }
  async function loadCrypto(historical=false) {
    setLoading(true); setError("");
    try {
      useCandles(await (historical?loadCryptoHistory(interval):loadCryptoCandles(interval)));
      setLoadedInterval(interval); setRefreshError("");
      setMessage(`Binance Spot · ${interval} · ${historical?"historical":"latest"} closed candles · loaded ${new Date().toLocaleTimeString()}`);
    } catch (e) { useCandles(new Map()); setError(e instanceof Error ? e.message : "Market data request failed."); }
    finally { setLoading(false); }
  }
  function run(csv: string, source: string) {
    try {
      const groups = parseMarketCsv(csv);
      setLoadedInterval(null); setAutoRefresh(false); setRefreshError("");
      const ranked = useCandles(groups); setError("");
      setMessage(`${source} · ${ranked.length} ranked symbols · ${groups.size - ranked.length} skipped (fewer than 21 candles).`);
    } catch (e) { useCandles(new Map()); setError(e instanceof Error ? e.message : "Could not read CSV."); }
  }
  return <div className="space-y-4">
    <section className="rounded-xl border border-border bg-card p-5 space-y-3">
      <h1 className="text-xl font-semibold">Market Scanner</h1>
      <p className="text-sm text-muted-foreground">Rank closed candles by trend, momentum and relative volume. Load Binance Spot data or import Forex candles from CSV.</p>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Crypto timeframe" value={interval} disabled={loading} onChange={e => setInterval(e.target.value as MarketInterval)} className="rounded-md border border-border bg-card px-3 py-2">{marketIntervals.map(i => <option key={i} value={i}>{i}</option>)}</select>
        <button disabled={loading} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60" onClick={()=>loadCrypto()}>{loading ? "Loading…" : "Load Binance crypto"}</button>
        <button disabled={loading} className="rounded-md border border-border px-4 py-2 disabled:opacity-60" onClick={()=>loadCrypto(true)}>{loading?"Loading…":"Load Binance history · up to 10,000"}</button>
        <button className="rounded-md bg-primary px-4 py-2 text-primary-foreground" onClick={() => run(sampleMarketCsv(), "Synthetic demo")}>Load demo</button>
        <label className="rounded-md border border-border px-4 py-2 cursor-pointer">Upload CSV<input className="sr-only" type="file" accept=".csv,.tsv,.txt,text/csv" onChange={async e => { const file = e.target.files?.[0]; if (file) { try { run(await readMarketCsvFile(file), file.name); } catch { setError("Could not read file."); } e.target.value = ""; } }} /></label>
      </div>
      <p className="text-xs text-muted-foreground">Columns: symbol,time,open,high,low,close,volume. Use at least 21 candles per symbol and one consistent timeframe.</p>
      <p className="text-xs text-muted-foreground">Historical Binance load fetches up to 10,000 closed candles each for BTC, ETH and SOL at the selected timeframe. Auto-refresh keeps the history and adds the latest candles.</p>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Load local MT5 Forex candles</summary>
        <p className="mt-2 text-xs text-muted-foreground">Run the local Forex collector on your Windows computer. It creates CSV files in <code>.market-data/forex/</code>, such as <code>forex-1h.csv</code>. Use Upload CSV above and select the matching file. The hosted website cannot read your local folder automatically.</p>
      </details>
      <p className="text-sm" role="status">{message}</p>
      {error && <p role="alert" className="text-loss">{error}</p>}
    </section>
    <SavedDatasets groups={groups} onLoad={(data,name)=>{setLoadedInterval(null);setAutoRefresh(false);setRefreshError("");useCandles(data);setError("");setMessage(`Saved dataset · ${name}`);}} />
    <SystemOverview groups={groups} syncReport={syncReport}/>
    <MarketSyncMonitor onReport={setSyncReport}/>
    <DailyMarketReports/>
    <OfficialMarketNews/>
    <CurrencyConverter/>
    {results.length > 0 && <section className="rounded-xl border border-border bg-card p-4 overflow-x-auto">
      <h2 className="mb-3 font-semibold">Ranked watchlist</h2>
      <table className="w-full text-sm text-left tabular-nums"><thead><tr className="text-muted-foreground">{["Symbol","Close","EMA 20","RSI 14","ATR 14","Relative volume","Score / 100"].map(h => <th key={h} className="p-2 whitespace-nowrap">{h}</th>)}</tr></thead>
      <tbody>{results.map(r => <tr key={r.symbol} className="border-t border-border">{[r.symbol,r.close.toFixed(2),r.ema.toFixed(2),r.rsi.toFixed(1),r.atr.toFixed(2),`${r.relativeVolume.toFixed(2)}×`,r.score].map((v,i) => <td key={i} className="p-2 whitespace-nowrap">{v}</td>)}</tr>)}</tbody></table>
    </section>}
    {selected && groups.has(selected) && <>
      <label className="flex items-center gap-3 text-sm">Analyze symbol <select value={selected} onChange={e => setSelected(e.target.value)} className="rounded-md border border-border bg-card px-3 py-2">{results.map(r => <option key={r.symbol}>{r.symbol}</option>)}</select></label>
      <ChartAnalysisPanel symbol={selected} candles={groups.get(selected)!} />
      <DataFreshness candles={groups.get(selected)!} crypto={loadedInterval !== null} auto={autoRefresh} onAuto={setAutoRefresh} refreshError={refreshError} />
      <PortfolioRiskPanel key={selected + message} symbol={selected} candle={groups.get(selected)!.at(-1)!} />
      <DecisionPanel key={selected + message} symbol={selected} candles={groups.get(selected)!} />
      <AnalysisModules key={selected + message} symbol={selected} candles={groups.get(selected)!} />
      <BacktestPanel key={selected + message} symbol={selected} candles={groups.get(selected)!} />
      <ResearchModules key={selected + message} symbol={selected} candles={groups.get(selected)!} />
      <PaperLimitOrders key={selected + message} symbol={selected} candle={groups.get(selected)!.at(-1)!} />
    </>}
    <p className="text-xs text-muted-foreground">Score is a simple ranking heuristic using EMA distance, RSI and relative volume. It does not predict returns or place orders.</p>
  </div>;
}
