import { useEffect, useState } from "react";
import { SimpleBacktestPanel } from "@/components/trading/SimpleBacktestPanel";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { applyPaperFill, createPaperLedger } from "@/lib/paper-ledger";
import { paperPnl } from "@/lib/paper-pnl";
import { loadCryptoHistory, loadCryptoSymbol, marketIntervals, type MarketInterval } from "@/lib/crypto-market-data";
import type { Candle } from "@/lib/candle";
import { parseMarketCsv } from "@/lib/market-scanner";

type Venue = "OpenTick" | "Vembit";
type Guard = { entry: number; quantity: number; stop: number; target: number };
type EngineBar = { t: number; o: number; h: number; l: number; c: number; v: number };
type IndicatorPoint = { t: number; v: number };
type OpenTickEngine = {
  ema: (bars: EngineBar[], period: number) => IndicatorPoint[];
  sma: (bars: EngineBar[], period: number) => IndicatorPoint[];
  bollinger: (bars: EngineBar[], period: number, k: number) => { upper: IndicatorPoint[]; middle: IndicatorPoint[]; lower: IndicatorPoint[] };
  vwap: (bars: EngineBar[], session: number) => IndicatorPoint[];
};
declare global { interface Window { OT?: OpenTickEngine } }
type Indicator = "EMA 20" | "SMA 20" | "Bollinger Bands" | "VWAP";
const keyFor = (venue: Venue, symbol: string) => `${venue}:${symbol}`;
const money = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });

function loadOpenTickEngine() {
  if (window.OT) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-opentick-engine]");
    const script = existing || document.createElement("script");
    script.src = "/vendor/opentick/engine.js";
    script.dataset.opentickEngine = "true";
    script.onload = () => window.OT ? resolve() : reject(new Error("OpenTick engine did not start."));
    script.onerror = () => reject(new Error("OpenTick engine could not load."));
    if (!existing) document.head.appendChild(script);
  });
}

function CandleChart({ candles, stop, target, entry, indicator, onLevel }: { candles: Candle[]; stop: number; target: number; entry: number; indicator: Indicator; onLevel: (which: "stop" | "target", value: number) => void }) {
  const rows = candles.slice(-65);
  if (!rows.length) return <div className="grid h-72 place-items-center text-sm text-muted-foreground">Load candles to view the chart.</div>;
  const min = Math.min(...rows.map(c => c.low), stop), max = Math.max(...rows.map(c => c.high), target);
  const pad = (max - min || max * .01) * .09, low = Math.max(0, min - pad), high = max + pad;
  const y = (p: number) => 16 + (high - p) / (high - low || 1) * 254;
  const step = 760 / rows.length;
  const bars: EngineBar[] = rows.map(c => ({ t: Math.floor(Date.parse(c.time) / 1000), o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume }));
  const engine = window.OT;
  const lines: Array<{ label: string; color: string; points: IndicatorPoint[] }> = [];
  if (engine) {
    if (indicator === "EMA 20") lines.push({ label: indicator, color: "#fbbf24", points: engine.ema(bars, 20) });
    else if (indicator === "SMA 20") lines.push({ label: indicator, color: "#fbbf24", points: engine.sma(bars, 20) });
    else if (indicator === "Bollinger Bands") {
      const bands = engine.bollinger(bars, 20, 2);
      lines.push({ label: "Upper", color: "#a78bfa", points: bands.upper }, { label: "Middle", color: "#fbbf24", points: bands.middle }, { label: "Lower", color: "#a78bfa", points: bands.lower });
    } else lines.push({ label: indicator, color: "#38bdf8", points: engine.vwap(bars, 86400) });
  }
  const paths = lines.map(line => ({ ...line, coordinates: line.points.flatMap(point => {
    const index = rows.findIndex(c => Math.floor(Date.parse(c.time) / 1000) === point.t);
    return index < 0 ? [] : [`${(step * (index + .5)).toFixed(1)},${y(point.v).toFixed(1)}`];
  }).join(" ") }));
  function drag(which: "stop" | "target", event: React.PointerEvent<SVGLineElement>) {
    const svg = event.currentTarget.ownerSVGElement; if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const move = (e: PointerEvent) => { const localY = (e.clientY - rect.top) * 300 / rect.height; onLevel(which, high - Math.max(16, Math.min(270, localY - 16)) / 254 * (high - low)); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }
  return <svg viewBox="0 0 820 300" className="w-full touch-none" role="img" aria-label="Candlestick chart with draggable stop and target levels">
    {[0,1,2,3,4].map(i => { const p = low + (high - low) * i / 4; return <g key={i}><line x1="0" x2="770" y1={y(p)} y2={y(p)} stroke="currentColor" opacity=".12"/><text x="776" y={y(p)+4} fontSize="10" fill="currentColor" opacity=".7">{p.toPrecision(5)}</text></g>; })}
    {rows.map((c,i) => { const x = step * (i + .5), color = c.close >= c.open ? "#20b887" : "#ef6464"; return <g key={c.time}><line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={color}/><rect x={x-step*.3} y={Math.min(y(c.open),y(c.close))} width={Math.max(1,step*.6)} height={Math.max(1,Math.abs(y(c.open)-y(c.close)))} fill={color}/></g>; })}
    {paths.map(line => <polyline key={line.label} points={line.coordinates} fill="none" stroke={line.color} strokeWidth="1.5"/>)}
    <line x1="0" x2="770" y1={y(entry)} y2={y(entry)} stroke="#60a5fa" strokeDasharray="4 4"/><text x="5" y={y(entry)-5} fill="#60a5fa" fontSize="11">Entry {entry.toPrecision(6)}</text>
    <line onPointerDown={e=>drag("stop",e)} x1="0" x2="770" y1={y(stop)} y2={y(stop)} stroke="#ef6464" strokeWidth="3" className="cursor-ns-resize"/><text x="5" y={y(stop)-5} fill="#ef6464" fontSize="11" pointerEvents="none">SL {stop.toPrecision(6)}</text>
    <line onPointerDown={e=>drag("target",e)} x1="0" x2="770" y1={y(target)} y2={y(target)} stroke="#20b887" strokeWidth="3" className="cursor-ns-resize"/><text x="5" y={y(target)-5} fill="#20b887" fontSize="11" pointerEvents="none">Target {target.toPrecision(6)}</text>
  </svg>;
}

export function TradingSimulatorPage({ venue }: { venue: Venue }) {
  const { data, update } = useAccountWorkspace();
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState<MarketInterval>("1h");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [uploadedMarkets, setUploadedMarkets] = useState<Map<string, Candle[]>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState("0.01");
  const [marketPrice, setMarketPrice] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"dashboard" | "trade" | "journal" | "backtest">("dashboard");
  const [indicator, setIndicator] = useState<Indicator>("EMA 20");
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState("");
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const guards = data.paperTradeGuards as Record<string, Guard> | undefined;
  const id = keyFor(venue, symbol);
  const ledger = data.paperLedgers?.[id] || createPaperLedger(10000);
  const last = candles.at(-1);
  const chartCandles = replayIndex === null ? candles : candles.slice(0, replayIndex + 1);
  const guard = guards?.[id];
  const mark = marketPrice ?? last?.close ?? 0;
  const pnl = mark > 0 ? paperPnl(ledger, mark) : { unrealized: 0, realized: 0 } as ReturnType<typeof paperPnl>;
  const riskReward = guard && guard.stop !== guard.entry ? Math.abs((guard.target - guard.entry) / (guard.entry - guard.stop)) : 0;
  const isCrypto = ["BTCUSDT", "ETHUSDT", "SOLUSDT"].includes(symbol);
  const status = venue === "OpenTick" ? `OpenTick chart engine${engineReady ? " ready" : " loading"} · crypto + CSV` : "Vembit page · local paper mode · crypto + CSV";
  const equity = ledger.cash + ledger.units * mark;
  const venueHistory = Object.entries(data.paperLedgers || {})
    .filter(([accountKey]) => accountKey.startsWith(`${venue}:`))
    .flatMap(([accountKey, account]) => account.fills.map(fill => ({ ...fill, symbol: accountKey.slice(venue.length + 1) })))
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    const imported = uploadedMarkets.get(symbol);
    if (imported) { setCandles(imported); setMarketPrice(imported.at(-1)?.close ?? null); setLoading(false); return () => controller.abort(); }
    if (!isCrypto) { setCandles([]); setMarketPrice(null); setLoading(false); return () => controller.abort(); }
    setMarketPrice(null);
    loadCryptoSymbol(symbol as "BTCUSDT" | "ETHUSDT" | "SOLUSDT", interval, controller.signal)
      .then(setCandles).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load candles."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [symbol, interval, uploadedMarkets, isCrypto]);

  useEffect(() => {
    let active = true;
    void loadOpenTickEngine().then(() => { if (active) { setEngineReady(true); setEngineError(""); } })
      .catch(e => { if (active) setEngineError(e instanceof Error ? e.message : "Chart engine could not load."); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (tab !== "trade") return;
    if (!isCrypto) return;
    let closing = false;
    const checkPrice = async () => {
      try {
        const response = await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`);
        if (!response.ok) throw Error("Ticker unavailable.");
        const quote = await response.json();
        const price = Number(quote.price);
        if (!Number.isFinite(price) || price <= 0) throw Error("Invalid ticker.");
        setMarketPrice(price);
        if (!guard || ledger.units <= 0 || closing) return;
        const stopHit = price <= guard.stop, targetHit = price >= guard.target;
        if (!stopHit && !targetHit) return;
        closing = true;
        const fillPrice = stopHit ? guard.stop : guard.target;
        const next = applyPaperFill(ledger, { side: "Sell", quantity: Math.min(guard.quantity, ledger.units), price: fillPrice, time: new Date().toISOString(), kind: "Manual", model: "Close" });
        update({ paperLedgers: { ...data.paperLedgers, [id]: next }, paperTradeGuards: Object.fromEntries(Object.entries(data.paperTradeGuards || {}).filter(([key]) => key !== id)) });
        setMessage(`Paper position closed at ${money(fillPrice)} (${stopHit ? "stop loss" : "target"}).`);
      } catch { /* Keep the last known mark when the public feed is briefly unavailable. */ }
    };
    void checkPrice();
    const timer = window.setInterval(() => void checkPrice(), 5000);
    return () => window.clearInterval(timer);
  }, [symbol, tab, id, guard?.stop, guard?.target, guard?.quantity, ledger.units, ledger.fills.length, isCrypto]);

  useEffect(() => {
    if (!replayPlaying || replayIndex === null) return;
    if (replayIndex >= candles.length - 1) { setReplayPlaying(false); return; }
    const timer = window.setInterval(() => setReplayIndex(index => index === null || index >= candles.length - 1 ? index : index + 1), 450);
    return () => window.clearInterval(timer);
  }, [replayPlaying, replayIndex, candles.length]);

  function trade(side: "Buy" | "Sell") {
    if (!last) return;
    const qty = Number(quantity);
    try {
      if (!Number.isFinite(qty) || qty <= 0) throw Error("Enter a quantity greater than zero.");
      const fillPrice = marketPrice ?? last.close;
      const next = applyPaperFill(ledger, { side, quantity: qty, price: fillPrice, time: new Date().toISOString(), kind: "Manual", model: "Close" });
      update({ paperLedgers: { ...data.paperLedgers, [id]: next } });
      const nextGuards = { ...(data.paperTradeGuards as Record<string, Guard> | undefined) };
      if (side === "Buy") nextGuards[id] = { entry: fillPrice, quantity: qty, stop: fillPrice * .98, target: fillPrice * 1.04 };
      else delete nextGuards[id];
      update({ paperTradeGuards: nextGuards });
      setMessage(`${side} simulated at ${money(fillPrice)}. No real order was sent.`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Paper order was not accepted."); }
  }
  function moveLevel(which: "stop" | "target", price: number) { if (!guard) return; update({ paperTradeGuards: { ...(data.paperTradeGuards as Record<string, Guard> | undefined), [id]: { ...guard, [which]: price } } }); }
  async function loadBacktestHistory() {
    if (!isCrypto) { setCandles(uploadedMarkets.get(symbol) || candles); setError(""); return; }
    setLoading(true); setError("");
    try { const historical = await loadCryptoHistory(interval, undefined, 10000); setCandles(historical.get(symbol) || []); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load historical candles."); }
    finally { setLoading(false); }
  }

  const tabs = [
    ["dashboard", "Dashboard"], ["trade", "Paper Trade"], ["journal", "Journal / Trade History"], ["backtest", "Backtest"],
  ] as const;
  const symbolSelect = (label: string) => <label className="text-sm">{label}<select value={symbol} onChange={e=>setSymbol(e.target.value)} className="ml-2 rounded-md border border-border bg-background px-3 py-2"><option>BTCUSDT</option><option>ETHUSDT</option><option>SOLUSDT</option>{[...uploadedMarkets.keys()].filter(x=>!isCrypto).map(x=><option key={x}>{x}</option>)}</select></label>;

  return <div className="space-y-4">
    <header className="rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-semibold">{venue} Trading</h1><p className="mt-1 text-sm text-muted-foreground">Paper trades and historical backtests only. Real-money orders are disabled.</p></div><span className="rounded-full border border-border px-3 py-1 text-xs">{status}</span></div></header>
    <nav aria-label={`${venue} trading sections`} className="flex flex-wrap gap-2 border-b border-border">{tabs.map(([value, label])=><button key={value} onClick={()=>setTab(value)} aria-current={tab===value?"page":undefined} className={`px-3 py-2 text-sm ${tab===value?"border-b-2 border-primary font-semibold":"text-muted-foreground"}`}>{label}</button>)}</nav>

    {tab === "dashboard" && <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Paper account overview</h2><p className="mt-1 text-sm text-muted-foreground">{symbol} · {loading?"Updating market mark…":`Mark ${money(mark)}`}</p></div><button onClick={()=>setTab("trade")} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Open paper trade</button></div>
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-5">{[["Account equity",money(equity)],["Cash",money(ledger.cash)],["Position value",money(ledger.units*mark)],["Realized P&L",money(pnl.realized)],["Unrealized P&L",money(pnl.unrealized)]].map(([label,value])=><div key={label} className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-semibold tabular-nums">{value}</p></div>)}</div>
      </section>
      <section className="rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Open position</h2>{ledger.units>0?<div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4"><div><p className="text-xs text-muted-foreground">Symbol / quantity</p><p className="mt-1 font-medium">{symbol} · {money(ledger.units)}</p></div><div><p className="text-xs text-muted-foreground">Average entry</p><p className="mt-1 font-medium">{money(pnl.averageEntry)}</p></div><div><p className="text-xs text-muted-foreground">Stop loss / target</p><p className="mt-1 font-medium">{guard?`${money(guard.stop)} / ${money(guard.target)}`:"Not set"}</p></div><div><p className="text-xs text-muted-foreground">Unrealized P&L</p><p className="mt-1 font-medium">{money(pnl.unrealized)}</p></div></div>:<p className="mt-2 text-sm text-muted-foreground">No open {symbol} position. Paper trades you place appear here.</p>}</section>
      <section className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Recent paper activity</h2><button onClick={()=>setTab("journal")} className="text-sm text-primary">View trade history</button></div>{venueHistory.length?<div className="mt-3 divide-y divide-border">{venueHistory.slice(0,5).map((fill,index)=><div key={`${fill.symbol}-${fill.time}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span><strong>{fill.symbol}</strong> · <span className={fill.side==="Buy"?"text-profit":"text-loss"}>{fill.side}</span> · {money(fill.quantity)} @ {money(fill.price)}</span><span className="text-xs text-muted-foreground">{new Date(fill.time).toLocaleString()}</span></div>)}</div>:<p className="mt-2 text-sm text-muted-foreground">No paper trades yet.</p>}</section>
    </div>}

    {tab === "trade" && <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-4"><div className="mb-3 flex flex-wrap items-center gap-2">{symbolSelect("Symbol")}<label className="text-sm">Timeframe <select value={interval} onChange={e=>setInterval(e.target.value as MarketInterval)} className="ml-2 rounded-md border border-border bg-background px-3 py-2">{marketIntervals.map(x=><option key={x}>{x}</option>)}</select></label><label className="text-sm">Indicator <select value={indicator} onChange={e=>setIndicator(e.target.value as Indicator)} className="ml-2 rounded-md border border-border bg-background px-3 py-2">{["EMA 20","SMA 20","Bollinger Bands","VWAP"].map(x=><option key={x}>{x}</option>)}</select></label><label className="cursor-pointer rounded-md border border-border px-3 py-2 text-xs">Import stock candles<input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const parsed=parseMarketCsv(await file.text());setUploadedMarkets(current=>new Map([...current,...parsed]));const imported=[...parsed.keys()][0];if(imported){setSymbol(imported);setCandles(parsed.get(imported)||[]);}setError("");}catch(err){setError(err instanceof Error?err.message:"Could not read candle CSV.");}e.target.value="";}}/></label><span className="text-xs text-muted-foreground">{loading?"Loading…":mark?`Paper mark ${money(mark)} · ${isCrypto?"Binance":"imported CSV"}`:""}</span></div>
        {error?<p role="alert" className="py-16 text-center text-sm text-loss">{error}</p>:<CandleChart candles={chartCandles} entry={guard?.entry ?? last?.close ?? 0} stop={guard?.stop ?? (last?.close ?? 0)*.98} target={guard?.target ?? (last?.close ?? 0)*1.04} indicator={indicator} onLevel={moveLevel}/>}
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3"><span className="text-xs text-muted-foreground">{engineReady?`${indicator} · OpenTick engine`:(engineError||"Loading OpenTick chart engine…")}</span><button disabled={candles.length<2} onClick={()=>{setReplayIndex(Math.max(0,candles.length-65));setReplayPlaying(false);}} className="rounded-md border border-border px-3 py-1.5 text-xs disabled:opacity-50">Start replay</button>{replayIndex!==null&&<><button onClick={()=>setReplayPlaying(value=>!value)} className="rounded-md border border-border px-3 py-1.5 text-xs">{replayPlaying?"Pause":"Play"}</button><button onClick={()=>{setReplayIndex(null);setReplayPlaying(false);}} className="rounded-md border border-border px-3 py-1.5 text-xs">End replay</button><input aria-label="Replay candle" type="range" min="0" max={Math.max(0,candles.length-1)} value={Math.min(replayIndex,Math.max(0,candles.length-1))} onChange={e=>{setReplayPlaying(false);setReplayIndex(Number(e.target.value));}} className="min-w-40 flex-1"/><span className="text-xs text-muted-foreground">Bar {replayIndex+1} / {candles.length}</span></>}</div>
        {guard && <p className="text-xs text-muted-foreground">Drag the red SL or green Target line. Risk/reward {riskReward.toFixed(2)}:1. The public ticker is checked every 5 seconds; a hit closes this simulated position.</p>}
        <p className="mt-2 text-xs text-muted-foreground">CSV columns: symbol,time,open,high,low,close,volume. Imported stock candles are historical; paper fills use the latest imported close and no live stock quote is implied.</p>
      </section>
      <section className="rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Paper account · {symbol}</h2><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Cash",money(ledger.cash)],["Open units",money(ledger.units)],["Realized P&L",money(pnl.realized)],["Unrealized P&L",money(pnl.unrealized)]].map(([label,value])=><div key={label} className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-semibold tabular-nums">{value}</p></div>)}</div><div className="mt-4 flex flex-wrap items-end gap-2"><label className="text-sm">QTY<input value={quantity} onChange={e=>setQuantity(e.target.value)} type="number" min="0.000001" step="any" className="mt-1 block w-32 rounded-md border border-border bg-background px-3 py-2"/></label><button disabled={!last || ledger.units>0} onClick={()=>trade("Buy")} className="rounded-md bg-profit px-5 py-2 font-semibold text-white disabled:opacity-50">Buy</button><button disabled={!last || ledger.units<=0} onClick={()=>trade("Sell")} className="rounded-md bg-loss px-5 py-2 font-semibold text-white disabled:opacity-50">Sell / Close</button></div><p role="status" className="mt-2 min-h-5 text-xs text-muted-foreground">{message || "All orders are simulated in this account."}</p></section>
    </div>}

    {tab === "journal" && <section className="rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">Paper trade journal</h2><p className="mt-1 text-sm text-muted-foreground">All saved {venue} paper fills, across symbols. No real orders are included.</p></div><span className="text-sm text-muted-foreground">{venueHistory.length} fills</span></div>{venueHistory.length?<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="border-b border-border text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Date &amp; time</th><th className="px-3 py-2 font-medium">Symbol</th><th className="px-3 py-2 font-medium">Side</th><th className="px-3 py-2 text-right font-medium">Quantity</th><th className="px-3 py-2 text-right font-medium">Fill price</th><th className="px-3 py-2 text-right font-medium">Value</th></tr></thead><tbody className="divide-y divide-border">{venueHistory.map((fill,index)=><tr key={`${fill.symbol}-${fill.time}-${index}`}><td className="px-3 py-3 text-muted-foreground">{new Date(fill.time).toLocaleString()}</td><td className="px-3 py-3 font-medium">{fill.symbol}</td><td className={`px-3 py-3 font-medium ${fill.side==="Buy"?"text-profit":"text-loss"}`}>{fill.side}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.quantity)}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.price)}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.quantity*fill.price)}</td></tr>)}</tbody></table></div>:<div className="mt-4 rounded-lg border border-dashed border-border p-8 text-center"><p className="font-medium">Your trade history is empty</p><p className="mt-1 text-sm text-muted-foreground">Paper fills from the Paper Trade section will appear here.</p><button onClick={()=>setTab("trade")} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Go to Paper Trade</button></div>}</section>}

    {tab === "backtest" && <><div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">{symbolSelect("Backtest symbol")}<label className="text-sm">Timeframe <select value={interval} onChange={e=>setInterval(e.target.value as MarketInterval)} className="ml-2 rounded-md border border-border bg-background px-3 py-2">{marketIntervals.map(x=><option key={x}>{x}</option>)}</select></label><button onClick={()=>void loadBacktestHistory()} disabled={loading} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">{loading?"Loading…":isCrypto?"Load up to 10,000 historical candles":"Use imported stock history"}</button>{error&&<span role="alert" className="text-sm text-loss">{error}</span>}</div><SimpleBacktestPanel symbol={`${venue} · ${symbol}`} candles={candles}/></>}
  </div>;
}
