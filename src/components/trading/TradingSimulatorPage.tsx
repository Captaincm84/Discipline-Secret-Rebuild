import { useEffect, useState } from "react";
import { LayoutDashboard, CandlestickChart, NotebookText, ChartNoAxesCombined, Play, Pause, SkipBack, SkipForward, Square } from "lucide-react";
import { SimpleBacktestPanel } from "@/components/trading/SimpleBacktestPanel";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { applyPaperFill, createPaperLedger } from "@/lib/paper-ledger";
import { paperPnl } from "@/lib/paper-pnl";
import { loadCryptoSymbol, loadCryptoSymbolHistory, marketIntervals, type MarketInterval } from "@/lib/crypto-market-data";
import type { Candle } from "@/lib/candle";
import { parseMarketCsv } from "@/lib/market-scanner";
import { stochasticRsi } from "@/lib/technical-indicators";

type Venue = "OpenTick" | "Vembit";
type Guard = { entry: number; quantity: number; stop: number; target: number };
type Level = "entry" | "stop" | "target";
type TradePlan = Record<Level, number> & { entryEdited?: boolean };
type EngineBar = { t: number; o: number; h: number; l: number; c: number; v: number };
type IndicatorPoint = { t: number; v: number };
type OpenTickEngine = {
  ema: (bars: EngineBar[], period: number) => IndicatorPoint[];
  sma: (bars: EngineBar[], period: number) => IndicatorPoint[];
  bollinger: (bars: EngineBar[], period: number, k: number) => { upper: IndicatorPoint[]; middle: IndicatorPoint[]; lower: IndicatorPoint[] };
  vwap: (bars: EngineBar[], session: number) => IndicatorPoint[];
};
declare global { interface Window { OT?: OpenTickEngine } }
type Indicator = "EMA 20" | "SMA 20" | "Bollinger Bands" | "VWAP" | "RSI 14" | "Stochastic RSI";
const keyFor = (venue: Venue, symbol: string) => `${venue}:${symbol}`;
const money = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });

function SummaryCards({ items, columns = "sm:grid-cols-4" }: { items: Array<{ label: string; value: string; color: string }>; columns?: string }) {
  return <div className={`mt-3 grid grid-cols-2 gap-2 ${columns}`}>{items.map(item => <div key={item.label} className="rounded-lg border border-border bg-background/40 p-3"><p className="text-xs font-medium text-muted-foreground">{item.label}</p><p className={`mt-1 font-semibold tabular-nums ${item.color}`}>{item.value}</p></div>)}</div>;
}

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

function CandleChart({ candles, stop, target, entry, indicator, draggable, entryEditable, onLevel }: { candles: Candle[]; stop: number; target: number; entry: number; indicator: Indicator; draggable: boolean; entryEditable: boolean; onLevel: (which: Level, value: number) => void }) {
  const [dragValues, setDragValues] = useState<Partial<Record<Level, number>>>({});
  const [priceScale, setPriceScale] = useState(1);
  const rows = candles.slice(-65);
  if (!rows.length) return <div className="grid h-72 place-items-center text-sm text-muted-foreground">Load candles to view the chart.</div>;
  const shownStop = dragValues.stop ?? stop, shownTarget = dragValues.target ?? target, shownEntry = dragValues.entry ?? entry;
  const min = Math.min(...rows.map(c => c.low), stop, entry, target), max = Math.max(...rows.map(c => c.high), stop, entry, target);
  const pad = (max - min || max * .01) * .09, baseLow = Math.max(0, min - pad), baseHigh = max + pad;
  const center = (baseLow + baseHigh) / 2, range = (baseHigh - baseLow) / priceScale;
  const low = Math.max(0, center - range / 2), high = center + range / 2;
  const y = (p: number) => 16 + (high - p) / (high - low || 1) * 254;
  const step = 760 / rows.length;
  const bars: EngineBar[] = rows.map(c => ({ t: Math.floor(Date.parse(c.time) / 1000), o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume }));
  const engine = window.OT;
  const lines: Array<{ label: string; color: string; points: IndicatorPoint[] }> = [];
  if (engine && indicator !== "RSI 14" && indicator !== "Stochastic RSI") {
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
  const momentum = (indicator === "RSI 14" || indicator === "Stochastic RSI") ? stochasticRsi(rows.map(candle => candle.close)) : null;
  const momentumLines = momentum ? (indicator === "RSI 14"
    ? [{ label: "RSI 14", color: "#a78bfa", values: momentum.rsi }]
    : [{ label: "Stoch RSI K", color: "#22d3ee", values: momentum.k }, { label: "Stoch RSI D", color: "#fbbf24", values: momentum.d }]) : [];
  const momentumY = (value: number) => 108 - value * .9;
  const momentumPaths = momentumLines.map(line => ({ ...line, coordinates: line.values.flatMap((value, index) => value === null ? [] : [`${(step * (index + .5)).toFixed(1)},${momentumY(value).toFixed(1)}`]).join(" ") }));
  const latestValue = (series: Array<number | null> | undefined) => series ? [...series].reverse().find(value => value !== null) : undefined;
  const latestRsi = latestValue(momentum?.rsi);
  const latestK = latestValue(momentum?.k);
  const latestD = latestValue(momentum?.d);
  function drag(which: Level, event: React.PointerEvent<SVGLineElement>) {
    event.preventDefault();
    const svg = event.currentTarget.ownerSVGElement; if (!svg) return;
    const rect = svg.getBoundingClientRect();
    let nextValue = which === "stop" ? shownStop : which === "target" ? shownTarget : shownEntry;
    const move = (e: PointerEvent) => { const localY = Math.max(16, Math.min(270, (e.clientY - rect.top) * 300 / rect.height)); nextValue = high - (localY - 16) / 254 * (high - low); setDragValues(values => ({ ...values, [which]: nextValue })); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); onLevel(which, nextValue); setDragValues(values => ({ ...values, [which]: undefined })); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up, { once: true });
  }
  function dragPriceScale(event: React.PointerEvent<SVGRectElement>) {
    event.preventDefault();
    const startY = event.clientY, startScale = priceScale;
    const move = (pointer: PointerEvent) => setPriceScale(Math.max(.5, Math.min(12, startScale * Math.exp((startY - pointer.clientY) * .01))));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up, { once: true });
  }
  return <div className="space-y-2"><svg viewBox="0 0 820 300" className="w-full touch-none" role="img" aria-label="Candlestick chart with draggable stop and target levels">
    {[0,1,2,3,4].map(i => { const p = low + (high - low) * i / 4; return <g key={i}><line x1="0" x2="770" y1={y(p)} y2={y(p)} stroke="currentColor" opacity=".12"/><text x="776" y={y(p)+4} fontSize="10" fill="currentColor" opacity=".7">{p.toPrecision(5)}</text></g>; })}
    {rows.map((c,i) => { const x = step * (i + .5), color = c.close >= c.open ? "#20b887" : "#ef6464"; return <g key={c.time}><line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={color}/><rect x={x-step*.3} y={Math.min(y(c.open),y(c.close))} width={Math.max(1,step*.6)} height={Math.max(1,Math.abs(y(c.open)-y(c.close)))} fill={color}/></g>; })}
    {paths.map(line => <polyline key={line.label} points={line.coordinates} fill="none" stroke={line.color} strokeWidth="1.5"/>)}
    <line x1="0" x2="770" y1={y(shownEntry)} y2={y(shownEntry)} stroke="#60a5fa" strokeDasharray="4 4" pointerEvents="none"/>
    <line x1="0" x2="770" y1={y(shownEntry)} y2={y(shownEntry)} stroke="transparent" strokeWidth="16" pointerEvents={entryEditable ? "stroke" : "none"} className="cursor-ns-resize" onPointerDown={entryEditable ? e=>drag("entry",e) : undefined}/>
    <text x="5" y={y(shownEntry)-5} fill="#60a5fa" fontSize="11" pointerEvents="none">Entry {shownEntry.toPrecision(6)}</text>
    <line onPointerDown={draggable ? e=>drag("stop",e) : undefined} x1="0" x2="770" y1={y(shownStop)} y2={y(shownStop)} stroke="#ef6464" strokeWidth="14" strokeOpacity={draggable ? 0.01 : 0} pointerEvents={draggable ? "stroke" : "none"} className={draggable ? "cursor-ns-resize" : ""}/><line x1="0" x2="770" y1={y(shownStop)} y2={y(shownStop)} stroke="#ef6464" strokeWidth="3" pointerEvents="none"/><text x="5" y={y(shownStop)-5} fill="#ef6464" fontSize="11" pointerEvents="none">SL {shownStop.toPrecision(6)}</text>
    <line onPointerDown={draggable ? e=>drag("target",e) : undefined} x1="0" x2="770" y1={y(shownTarget)} y2={y(shownTarget)} stroke="#20b887" strokeWidth="14" strokeOpacity={draggable ? 0.01 : 0} pointerEvents={draggable ? "stroke" : "none"} className={draggable ? "cursor-ns-resize" : ""}/><line x1="0" x2="770" y1={y(shownTarget)} y2={y(shownTarget)} stroke="#20b887" strokeWidth="3" pointerEvents="none"/><text x="5" y={y(shownTarget)-5} fill="#20b887" fontSize="11" pointerEvents="none">Target {shownTarget.toPrecision(6)}</text>
    <rect x="772" y="0" width="48" height="300" fill="transparent" pointerEvents="all" className="cursor-ns-resize touch-none" onPointerDown={dragPriceScale} onDoubleClick={()=>setPriceScale(1)}><title>Drag the price scale up or down to zoom. Double-click to reset.</title></rect>
  </svg>{momentum && <svg viewBox="0 0 820 130" className="w-full" role="img" aria-label={indicator === "RSI 14" ? "Relative strength index, 14 period" : "Stochastic RSI, K and D lines"}>
    {[indicator === "RSI 14" ? 30 : 20, indicator === "RSI 14" ? 70 : 80].map(level => <g key={level}><line x1="0" x2="770" y1={momentumY(level)} y2={momentumY(level)} stroke="currentColor" strokeDasharray="4 4" opacity=".3"/><text x="776" y={momentumY(level)+4} fontSize="10" fill="currentColor" opacity=".7">{level}</text></g>)}
    {momentumPaths.map(line => <polyline key={line.label} points={line.coordinates} fill="none" stroke={line.color} strokeWidth="2"/>)}
    <text x="6" y="14" fontSize="11" fill="currentColor">{indicator === "RSI 14" ? `RSI 14 · ${latestRsi?.toFixed(1) ?? "warming up"}` : `Stoch RSI · K ${latestK?.toFixed(1) ?? "—"} · D ${latestD?.toFixed(1) ?? "—"}`}</text>
  </svg>}</div>;
}

export function TradingSimulatorPage({ venue }: { venue: Venue }) {
  const { data, update } = useAccountWorkspace();
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState<MarketInterval>("1h");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loadedFor, setLoadedFor] = useState("");
  const [uploadedMarkets, setUploadedMarkets] = useState<Map<string, Candle[]>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [quantity, setQuantity] = useState("0.01");
  const [marketPrice, setMarketPrice] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [levelDrafts, setLevelDrafts] = useState<Partial<Record<Level, string>>>({});
  const [plans, setPlans] = useState<Record<string, TradePlan>>({});
  const [tab, setTab] = useState<"dashboard" | "trade" | "journal" | "backtest">("dashboard");
  const [indicator, setIndicator] = useState<Indicator>("EMA 20");
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState("");
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [replayStart, setReplayStart] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [chartFullscreen, setChartFullscreen] = useState(false);
  const guards = data.paperTradeGuards as Record<string, Guard> | undefined;
  const id = keyFor(venue, symbol);
  const ledger = data.paperLedgers?.[id] || createPaperLedger(10000);
  const last = candles.at(-1);
  const chartCandles = replayIndex === null ? candles : candles.slice(0, replayIndex + 1);
  const defaultReplayStart = Math.max(0, candles.length - 65);
  const selectedReplayStart = Math.min(replayStart ?? defaultReplayStart, Math.max(0, candles.length - 1));
  const guard = guards?.[id];
  const pending = data.paperPendingEntries?.[id];
  const mark = marketPrice ?? last?.close ?? 0;
  const plan = plans[id] ?? { entry: mark, stop: mark * .98, target: mark * 1.04 };
  const levels = guard ?? pending ?? plan;
  const pnl = mark > 0 ? paperPnl(ledger, mark) : { unrealized: 0, realized: 0 } as ReturnType<typeof paperPnl>;
  const riskReward = guard && guard.stop !== guard.entry ? Math.abs((guard.target - guard.entry) / (guard.entry - guard.stop)) : 0;
  const isCrypto = ["BTCUSDT", "ETHUSDT", "SOLUSDT"].includes(symbol);
  const equity = ledger.cash + ledger.units * mark;
  const venueHistory = Object.entries(data.paperLedgers || {})
    .filter(([accountKey]) => accountKey.startsWith(`${venue}:`))
    .flatMap(([accountKey, account]) => {
      let units = 0, cost = 0;
      return account.fills.map(fill => {
        let profit: number | null = null;
        if (fill.side === "Buy") { units += fill.quantity; cost += fill.quantity * fill.price + (fill.fee || 0); }
        else if (units > 0) {
          const sold = Math.min(units, fill.quantity), averageCost = cost / units;
          profit = sold * (fill.price - averageCost) - (fill.fee || 0);
          cost -= sold * averageCost; units -= sold;
          if (units < 1e-10) { units = 0; cost = 0; }
        }
        return { ...fill, symbol: accountKey.slice(venue.length + 1), profit };
      });
    })
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

  useEffect(() => {
    if (loadedFor !== `${symbol}:${interval}` || !last || last.close <= 0) return;
    setPlans(current => current[id] ? current : { ...current, [id]: { entry: last.close, stop: last.close * .98, target: last.close * 1.04 } });
  }, [id, symbol, interval, loadedFor, last?.close]);
  useEffect(() => { setLevelDrafts({}); setReplayIndex(null); setReplayPlaying(false); setReplayStart(null); }, [id, interval]);
  useEffect(() => { if (tab !== "trade") setReplayPlaying(false); }, [tab]);

  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    const imported = uploadedMarkets.get(symbol);
    if (imported) { setCandles(imported); setLoadedFor(`${symbol}:${interval}`); setMarketPrice(imported.at(-1)?.close ?? null); setLoading(false); return () => controller.abort(); }
    if (!isCrypto) { setCandles([]); setLoadedFor(""); setMarketPrice(null); setLoading(false); return () => controller.abort(); }
    setMarketPrice(null);
    const historical = tab === "backtest";
    const request = historical
      ? loadCryptoSymbolHistory(symbol as "BTCUSDT" | "ETHUSDT" | "SOLUSDT", interval, controller.signal, 5000)
      : loadCryptoSymbol(symbol as "BTCUSDT" | "ETHUSDT" | "SOLUSDT", interval, controller.signal);
    request
      .then(rows => { if (!controller.signal.aborted) { setCandles(rows); setLoadedFor(`${symbol}:${interval}`); } }).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load candles."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [symbol, interval, uploadedMarkets, isCrypto, tab]);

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
        if (pending && ledger.units <= 0) {
          const hit = pending.kind === "Limit" ? price <= pending.entry : price >= pending.entry;
          if (hit && !closing) {
            closing = true;
            try {
              const next = applyPaperFill(ledger, { side: "Buy", quantity: pending.quantity, price, time: new Date().toISOString(), kind: pending.kind, model: "Close" });
              update({ paperLedgers: { ...data.paperLedgers, [id]: next }, paperTradeGuards: { ...data.paperTradeGuards, [id]: { entry: price, quantity: pending.quantity, stop: pending.stop, target: pending.target } }, paperPendingEntries: Object.fromEntries(Object.entries(data.paperPendingEntries || {}).filter(([key]) => key !== id)) });
              setMessage("Planned paper entry filled at the current quote.");
            } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Paper entry could not be filled."); }
            return;
          }
        }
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
  }, [symbol, tab, id, guard?.stop, guard?.target, guard?.quantity, pending, ledger.units, ledger.fills.length, isCrypto]);

  useEffect(() => {
    if (!replayPlaying || replayIndex === null) return;
    if (replayIndex >= candles.length - 1) { setReplayPlaying(false); return; }
    const timer = window.setInterval(() => setReplayIndex(index => index === null || index >= candles.length - 1 ? index : index + 1), 450);
    return () => window.clearInterval(timer);
  }, [replayPlaying, replayIndex, candles.length]);

  useEffect(() => {
    if (!chartFullscreen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setChartFullscreen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [chartFullscreen]);

  function trade(side: "Buy" | "Sell") {
    if (!last) return;
    const qty = Number(quantity);
    try {
      if (!Number.isFinite(qty) || qty <= 0) throw Error("Enter a quantity greater than zero.");
      const fillPrice = marketPrice ?? last.close;
      if (side === "Buy" && pending) throw Error("Cancel the pending entry before placing another buy.");
      if (side === "Buy" && (!(plan.stop < plan.entry) || !(plan.target > plan.entry))) throw Error("Set stop loss below entry and take profit above entry.");
      if (side === "Buy" && plan.entryEdited && Math.abs(plan.entry - fillPrice) > fillPrice * 0.000001) {
        if (!isCrypto) throw Error("Planned entries require a live crypto quote.");
        update({ paperPendingEntries: { ...data.paperPendingEntries, [id]: { entry: plan.entry, stop: plan.stop, target: plan.target, quantity: qty, kind: plan.entry < fillPrice ? "Limit" : "Stop" } } });
        setMessage("Paper entry is pending. It will be checked while this trading page is open.");
        return;
      }
      if (side === "Buy" && !(plan.stop < fillPrice && plan.target > fillPrice)) throw Error("Adjust stop loss and take profit around the current price.");
      const next = applyPaperFill(ledger, { side, quantity: qty, price: fillPrice, time: new Date().toISOString(), kind: "Manual", model: "Close" });
      update({ paperLedgers: { ...data.paperLedgers, [id]: next } });
      const nextGuards = { ...(data.paperTradeGuards as Record<string, Guard> | undefined) };
      if (side === "Buy") nextGuards[id] = { entry: fillPrice, quantity: qty, stop: plan.stop, target: plan.target };
      else if (ledger.units - qty > 1e-10 && nextGuards[id]) nextGuards[id] = { ...nextGuards[id], quantity: ledger.units - qty };
      else delete nextGuards[id];
      update({ paperTradeGuards: nextGuards });
      setMessage(`${side} simulated at ${money(fillPrice)}. No real order was sent.`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Paper order was not accepted."); }
  }
  function exitTrade() {
    if (!last || ledger.units <= 0) return;
    const fillPrice = marketPrice ?? last.close;
    try {
      const next = applyPaperFill(ledger, { side: "Sell", quantity: ledger.units, price: fillPrice, time: new Date().toISOString(), kind: "Manual", model: "Close" });
      update({ paperLedgers: { ...data.paperLedgers, [id]: next }, paperTradeGuards: Object.fromEntries(Object.entries(data.paperTradeGuards || {}).filter(([key]) => key !== id)) });
      setMessage(`Exit Trade simulated at ${money(fillPrice)}. No real order was sent.`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Paper position could not be closed."); }
  }
  function startReplay() { setReplayIndex(selectedReplayStart); setReplayPlaying(true); }
  function endReplay() { setReplayIndex(null); setReplayPlaying(false); }
  function stepReplay(direction: -1 | 1) {
    setReplayPlaying(false);
    setReplayIndex(current => Math.max(0, Math.min(candles.length - 1, (current ?? selectedReplayStart) + direction)));
  }
  function moveLevel(which: Level, price: number) {
    if (!Number.isFinite(price) || price <= 0) return;
    if (pending) { setMessage("Cancel the pending entry to edit its levels."); return; }
    if (guard) {
      if (which === "entry") { setMessage("A filled entry price cannot be changed."); return; }
      if ((which === "stop" && price >= guard.target) || (which === "target" && price <= guard.stop)) { setMessage("Stop loss must be below take profit."); return; }
      update({ paperTradeGuards: { ...guards, [id]: { ...guard, [which]: price } } });
    } else setPlans(current => ({ ...current, [id]: { ...plan, [which]: price, ...(which === "entry" ? { entryEdited: true } : {}) } }));
  }
  const tabs = [
    ["dashboard", "Dashboard"], ["trade", "Paper Trade"], ["journal", "Journal (Paper Trading)"], ["backtest", "Backtest"],
  ] as const;
  const symbolSelect = (label: string) => <label className="text-sm">{label}<select value={symbol} onChange={e=>setSymbol(e.target.value)} className="ml-2 rounded-md border border-border bg-background px-3 py-2"><option>BTCUSDT</option><option>ETHUSDT</option><option>SOLUSDT</option>{[...uploadedMarkets.keys()].map(x=><option key={x}>{x}</option>)}</select></label>;
  const pnlTone = (value: number) => value < 0 ? "text-loss" : "text-profit";

  return <div className="space-y-4">
    <nav aria-label={`${venue} trading sections`} className="flex flex-wrap gap-2 border-b border-border">{tabs.map(([value,label])=>{const Icon={dashboard:LayoutDashboard,trade:CandlestickChart,journal:NotebookText,backtest:ChartNoAxesCombined}[value];return <button key={value} type="button" title={label} aria-label={label} onClick={()=>setTab(value)} aria-current={tab===value?"page":undefined} className={`grid size-11 place-items-center ${tab===value?"border-b-2 border-primary text-primary":"text-muted-foreground hover:text-foreground"}`}><Icon className="size-5"/></button>;})}</nav>

    {tab === "dashboard" && <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Paper account overview</h2><p className="mt-1 text-sm text-muted-foreground">{symbol} · {loading?"Updating market mark…":`Mark ${money(mark)}`}</p></div><button onClick={()=>setTab("trade")} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Open paper trade</button></div>
        <SummaryCards columns="lg:grid-cols-5" items={[{label:"Account equity",value:money(equity),color:"text-sky-400"},{label:"Cash",value:money(ledger.cash),color:"text-sky-400"},{label:"Position value",value:money(ledger.units*mark),color:"text-sky-400"},{label:"Realized P&L",value:money(pnl.realized),color:pnlTone(pnl.realized)},{label:"Unrealized P&L",value:money(pnl.unrealized),color:pnlTone(pnl.unrealized)}]}/>
      </section>
      <section className="rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Open position</h2>{ledger.units>0?<div className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4"><div><p className="text-xs text-muted-foreground">Symbol / quantity</p><p className="mt-1 font-medium">{symbol} · {money(ledger.units)}</p></div><div><p className="text-xs text-muted-foreground">Average entry</p><p className="mt-1 font-medium">{money(pnl.averageEntry)}</p></div><div><p className="text-xs text-muted-foreground">Stop loss / target</p><p className="mt-1 font-medium">{guard?`${money(guard.stop)} / ${money(guard.target)}`:"Not set"}</p></div><div><p className="text-xs text-muted-foreground">Unrealized P&L</p><p className="mt-1 font-medium">{money(pnl.unrealized)}</p></div></div>:<p className="mt-2 text-sm text-muted-foreground">No open {symbol} position. Paper trades you place appear here.</p>}</section>
      <section className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Recent paper activity</h2><button onClick={()=>setTab("journal")} className="text-sm text-primary">View trade history</button></div>{venueHistory.length?<div className="mt-3 divide-y divide-border">{venueHistory.slice(0,5).map((fill,index)=><div key={`${fill.symbol}-${fill.time}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span><strong>{fill.symbol}</strong> · <span className={fill.side==="Buy"?"text-profit":"text-loss"}>{fill.side}</span> · {money(fill.quantity)} @ {money(fill.price)}</span><span className="text-xs text-muted-foreground">{new Date(fill.time).toLocaleString()}</span></div>)}</div>:<p className="mt-2 text-sm text-muted-foreground">No paper trades yet.</p>}</section>
    </div>}

    {tab === "trade" && <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-4"><div className="mb-3 flex flex-wrap items-center gap-2">{symbolSelect("Symbol")}<label className="text-sm">Timeframe <select value={interval} onChange={e=>setInterval(e.target.value as MarketInterval)} className="ml-2 rounded-md border border-border bg-background px-3 py-2">{marketIntervals.map(x=><option key={x}>{x}</option>)}</select></label><label className="text-sm">Indicator <select value={indicator} onChange={e=>setIndicator(e.target.value as Indicator)} className="ml-2 rounded-md border border-border bg-background px-3 py-2">{["EMA 20","SMA 20","Bollinger Bands","VWAP","RSI 14","Stochastic RSI"].map(x=><option key={x}>{x}</option>)}</select></label><details className="rounded-md border border-border px-3 py-2 text-xs"><summary className="cursor-pointer">Advanced · import CSV (optional)</summary><p className="mt-2 max-w-sm text-muted-foreground">Only use this if you already have historical candle data for another symbol. Crypto candles load automatically; you can skip this.</p><label className="mt-2 inline-block cursor-pointer rounded-md border border-border px-3 py-2">Choose candle CSV<input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const parsed=parseMarketCsv(await file.text());setUploadedMarkets(current=>new Map([...current,...parsed]));const imported=[...parsed.keys()][0];if(imported){setSymbol(imported);setCandles(parsed.get(imported)||[]);}setError("");}catch(err){setError(err instanceof Error?err.message:"Could not read candle CSV.");}e.target.value="";}}/></label><p className="mt-2 text-muted-foreground">CSV columns: symbol,time,open,high,low,close,volume.</p></details><span className="text-xs text-muted-foreground">{loading?"Loading…":mark?`Paper mark ${money(mark)} · ${isCrypto?"Binance":"imported CSV"}`:""}</span></div>
        <div className={chartFullscreen ? "fixed inset-0 z-[100] overflow-y-auto bg-background p-4" : "relative"}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Running P&amp;L <strong className={`ml-1 ${ledger.units>0?pnlTone(pnl.unrealized):"text-muted-foreground"}`}>{ledger.units>0?money(pnl.unrealized):"—"}</strong></p><button onClick={()=>setChartFullscreen(value=>!value)} className="rounded-md border border-border px-3 py-1.5 text-xs">{chartFullscreen?"Exit full screen":"Full screen chart"}</button></div>
          {error?<p role="alert" className="py-16 text-center text-sm text-loss">{error}</p>:<CandleChart candles={chartCandles} entry={levels.entry} stop={levels.stop} target={levels.target} indicator={indicator} draggable={Boolean(last) && !pending} entryEditable={Boolean(last) && !guard && !pending} onLevel={moveLevel}/>}
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs text-muted-foreground">{indicator} · Chart</span>
            <div role="group" aria-label="Replay controls" className="flex items-center gap-1">
              {replayIndex!==null && <button type="button" title="Previous candle" aria-label="Previous candle" disabled={replayIndex<=0} onClick={()=>stepReplay(-1)} className="grid size-9 place-items-center rounded-md border border-border disabled:opacity-40"><SkipBack className="size-4"/></button>}
              <button type="button" title={replayPlaying?"Pause replay":"Start replay"} aria-label={replayPlaying?"Pause replay":"Start replay"} disabled={candles.length<2} onClick={()=>{if(replayIndex===null){startReplay();return;} if(!replayPlaying&&replayIndex>=candles.length-1)setReplayIndex(selectedReplayStart);setReplayPlaying(!replayPlaying);}} className="grid size-9 place-items-center rounded-md bg-primary text-primary-foreground disabled:opacity-40">{replayPlaying?<Pause className="size-4"/>:<Play className="size-4"/>}</button>
              {replayIndex!==null && <><button type="button" title="Next candle" aria-label="Next candle" disabled={replayIndex>=candles.length-1} onClick={()=>stepReplay(1)} className="grid size-9 place-items-center rounded-md border border-border disabled:opacity-40"><SkipForward className="size-4"/></button><button type="button" title="End replay" aria-label="End replay" onClick={endReplay} className="grid size-9 place-items-center rounded-md border border-border"><Square className="size-4"/></button></>}
            </div>
            <label className="flex min-w-40 flex-1 items-center gap-2 text-xs text-muted-foreground">{replayIndex===null?"Start from candle":"Replay candle"}<input aria-label={replayIndex===null?"Replay start candle":"Replay candle"} type="range" min="0" max={Math.max(0,candles.length-1)} value={replayIndex??selectedReplayStart} disabled={candles.length<2} onChange={event=>{const value=Number(event.target.value);if(replayIndex===null)setReplayStart(value);else{setReplayPlaying(false);setReplayIndex(value);}}} className="min-w-20 flex-1"/><span className="tabular-nums">{(replayIndex??selectedReplayStart)+1} / {candles.length}</span></label>
          </div>
          {last && <div className="mt-3 flex flex-wrap items-end gap-3">
            {(["entry","stop","target"] as const).map(level=><label key={level} className="text-xs text-muted-foreground">{level==="entry"?"Entry":level==="stop"?"Stop loss":"Take profit"}
              <input aria-label={level==="entry"?"Entry price":level==="stop"?"Stop loss price":"Take profit price"} type="number" min="0.00000001" step="any" disabled={Boolean(pending)||(level==="entry"&&Boolean(guard))} value={levelDrafts[level]??String(Number(levels[level].toPrecision(10)))}
                onChange={event=>setLevelDrafts(current=>({...current,[level]:event.target.value}))} onBlur={()=>{const draft=levelDrafts[level];if(draft!==undefined)moveLevel(level,Number(draft));setLevelDrafts(current=>({...current,[level]:undefined}));}}
                className={`mt-1 block w-32 rounded-md border border-border bg-background px-2 py-1.5 text-sm ${level==="entry"?"text-sky-400":level==="stop"?"text-rose-400":"text-emerald-400"}`}/>
            </label>)}
            <span className="pb-1 text-xs text-muted-foreground">{guard?`Filled entry · Risk/reward ${riskReward.toFixed(2)}:1`:pending?"Pending paper entry":"Drag lines or enter prices to plan a paper buy."}</span>
            {pending && <button type="button" onClick={()=>{update({paperPendingEntries:Object.fromEntries(Object.entries(data.paperPendingEntries||{}).filter(([key])=>key!==id))});setMessage("Pending paper entry cancelled.");}} className="rounded-md border border-border px-3 py-2 text-xs">Cancel pending entry</button>}
          </div>}
        </div>
      </section>
      <section className="rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Paper account · {symbol}</h2><SummaryCards items={[{label:"Cash",value:money(ledger.cash),color:"text-sky-400"},{label:"Open units",value:money(ledger.units),color:"text-sky-400"},{label:"Realized P&L",value:money(pnl.realized),color:pnlTone(pnl.realized)},{label:"Unrealized P&L",value:money(pnl.unrealized),color:pnlTone(pnl.unrealized)}]}/><div className="mt-4 flex flex-wrap items-end gap-2"><label className="text-sm">QTY<input value={quantity} onChange={e=>setQuantity(e.target.value)} type="number" min="0.000001" step="any" className="mt-1 block w-32 rounded-md border border-border bg-background px-3 py-2"/></label><button disabled={!last || ledger.units>0} onClick={()=>trade("Buy")} className="rounded-md bg-profit px-5 py-2 font-semibold text-white disabled:opacity-50">Buy</button><button disabled={!last || ledger.units<=0} onClick={()=>trade("Sell")} className="rounded-md border border-loss px-4 py-2 font-semibold text-loss disabled:opacity-50">Sell QTY</button><button disabled={!last || ledger.units<=0} onClick={exitTrade} className="rounded-md bg-loss px-4 py-2 font-semibold text-white disabled:opacity-50">Exit Trade</button></div><p role="status" className="mt-2 min-h-5 text-xs text-muted-foreground">{message || "All orders are simulated in this account."}</p></section>
    </div>}

    {tab === "journal" && <section className="rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">Paper trade journal</h2><p className="mt-1 text-sm text-muted-foreground">All saved {venue} paper fills, across symbols. No real orders are included.</p></div><span className="text-sm text-muted-foreground">{venueHistory.length} fills</span></div>{venueHistory.length?<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-border text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Date &amp; time</th><th className="px-3 py-2 font-medium">Symbol</th><th className="px-3 py-2 font-medium">Side</th><th className="px-3 py-2 text-right font-medium">Quantity</th><th className="px-3 py-2 text-right font-medium">Fill price</th><th className="px-3 py-2 text-right font-medium">Value</th><th className="px-3 py-2 text-right font-medium">Profit</th></tr></thead><tbody className="divide-y divide-border">{venueHistory.map((fill,index)=><tr key={`${fill.symbol}-${fill.time}-${index}`}><td className="px-3 py-3 text-muted-foreground">{new Date(fill.time).toLocaleString()}</td><td className="px-3 py-3 font-medium">{fill.symbol}</td><td className={`px-3 py-3 font-medium ${fill.side==="Buy"?"text-profit":"text-loss"}`}>{fill.side}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.quantity)}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.price)}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.quantity*fill.price)}</td><td className={`px-3 py-3 text-right font-medium tabular-nums ${fill.profit===null?"text-muted-foreground":pnlTone(fill.profit)}`}>{fill.profit===null?"—":money(fill.profit)}</td></tr>)}</tbody></table></div>:<div className="mt-4 rounded-lg border border-dashed border-border p-8 text-center"><p className="font-medium">Your trade history is empty</p><p className="mt-1 text-sm text-muted-foreground">Paper fills from the Paper Trade section will appear here.</p><button onClick={()=>setTab("trade")} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Go to Paper Trade</button></div>}</section>}

    {tab === "backtest" && <><div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">{symbolSelect("Backtest symbol")}<label className="text-sm">Timeframe <select value={interval} onChange={e=>setInterval(e.target.value as MarketInterval)} className="ml-2 rounded-md border border-border bg-background px-3 py-2">{marketIntervals.map(x=><option key={x}>{x}</option>)}</select></label><span className="text-xs text-muted-foreground">{loading?"Loading up to 5,000 recent candles…":uploadedMarkets.has(symbol)?`${candles.length} imported candles ready`:`${candles.length} recent closed candles loaded automatically`}</span>{error&&<span role="alert" className="text-sm text-loss">{error}</span>}</div><SimpleBacktestPanel symbol={`${venue} · ${symbol}`} candles={candles} loading={loading}/></>}
  </div>;
}
