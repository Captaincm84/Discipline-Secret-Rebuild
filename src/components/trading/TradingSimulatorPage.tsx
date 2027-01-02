import { usePageTab } from "@/lib/page-navigation";
import {demoCandles} from "@/lib/demo-market";
import {useDemo,demoDate} from "@/lib/demo";
import { useEffect, useState, useId } from "react";
import { Play, Pause, SkipBack, SkipForward, Square, ShieldCheck } from "lucide-react";
import { SimpleBacktestPanel } from "@/components/trading/SimpleBacktestPanel";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { applyPaperFill, createPaperLedger } from "@/lib/paper-ledger";
import { paperPnl, paperFillResults } from "@/lib/paper-pnl";
import { usePaperMarks } from "@/lib/paper-marks";
import { activePaperVenue, applyAccountPaperFill, paperAccountCash, paperBuyingPower, PAPER_CAPITAL } from "@/lib/paper-account";
import { entryTriggered, validPaperLevels, replayDelay } from "@/lib/paper-order";
import { useTabSwipe } from "@/lib/tab-swipe";
import { loadCryptoSymbol, loadCryptoSymbolHistory, marketIntervals, type MarketInterval } from "@/lib/crypto-market-data";
import type { Candle } from "@/lib/candle";
import { parseMarketCsv } from "@/lib/market-scanner";
import { stochasticRsi } from "@/lib/technical-indicators";
import { loadMt5PaperMarket, mt5PaperSymbols } from "@/lib/mt5-paper-market";

type Guard = { entry: number; quantity: number; stop: number; target: number; side?: "Buy" | "Sell"; replayTime?: string };
type Level = "entry" | "stop" | "target";
type TradePlan = Record<Level, number> & { entryEdited?: boolean; levelsEdited?: boolean };
type EngineBar = { t: number; o: number; h: number; l: number; c: number; v: number };
type IndicatorPoint = { t: number; v: number };
type OpenTickEngine = {
  ema: (bars: EngineBar[], period: number) => IndicatorPoint[];
  sma: (bars: EngineBar[], period: number) => IndicatorPoint[];
  bollinger: (bars: EngineBar[], period: number, k: number) => { upper: IndicatorPoint[]; middle: IndicatorPoint[]; lower: IndicatorPoint[] };
  vwap: (bars: EngineBar[], session: number) => IndicatorPoint[];
};
declare global { interface Window { OT?: OpenTickEngine } }
type Indicator = "None" | "EMA 20" | "SMA 20" | "Bollinger Bands" | "VWAP" | "RSI 14" | "Stochastic RSI";
const keyFor = (venue: string, symbol: string) => `${venue}:${symbol}`;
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

function CandleChart({ candles, stop, target, entry, indicator, draggable, entryEditable, signedQuantity, onLevel }: { candles: Candle[]; stop: number; target: number; entry: number; indicator: Indicator; draggable: boolean; entryEditable: boolean; signedQuantity: number; onLevel: (which: Level, value: number) => void }) {
  const [dragValues, setDragValues] = useState<Partial<Record<Level, number>>>({});
  const [priceScale, setPriceScale] = useState(1);
  const [pricePan, setPricePan] = useState(0);
  const [barOffset, setBarOffset] = useState(0);
  const clipId = useId();
  const end = Math.max(1, candles.length - Math.min(barOffset, Math.max(0, candles.length-10)));
  const rows = candles.slice(Math.max(0,end-65),end);
  if (!rows.length) return <div className="grid h-72 place-items-center text-sm text-muted-foreground">Load candles to view the chart.</div>;
  const shownStop = dragValues.stop ?? stop, shownTarget = dragValues.target ?? target, shownEntry = dragValues.entry ?? entry;
  const min = Math.min(...rows.map(c => c.low), stop, entry, target), max = Math.max(...rows.map(c => c.high), stop, entry, target);
  const pad = (max - min || max * .01) * .09, baseLow = Math.max(0, min - pad), baseHigh = max + pad;
  const center = (baseLow + baseHigh) / 2 + pricePan*(baseHigh-baseLow), range = (baseHigh - baseLow) / priceScale;
  const low = center - range / 2, high = center + range / 2;
  const y = (p: number) => 16 + (high - p) / (high - low || 1) * 254;
  const step = 760 / rows.length;
  const bars: EngineBar[] = rows.map(c => ({ t: Math.floor(Date.parse(c.time) / 1000), o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume }));
  const engine = window.OT;
  const lines: Array<{ label: string; color: string; points: IndicatorPoint[] }> = [];
  if (engine && indicator !== "None" && indicator !== "RSI 14" && indicator !== "Stochastic RSI") {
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
    event.stopPropagation();
    const svg = event.currentTarget.ownerSVGElement; if (!svg) return;
    const rect = svg.getBoundingClientRect();
    let nextValue = which === "stop" ? shownStop : which === "target" ? shownTarget : shownEntry;
    const move = (e: PointerEvent) => { const localY = Math.max(16, Math.min(270, (e.clientY - rect.top) * 300 / rect.height)); nextValue = high - (localY - 16) / 254 * (high - low); setDragValues(values => ({ ...values, [which]: nextValue })); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); onLevel(which, nextValue); setDragValues(values => ({ ...values, [which]: undefined })); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up, { once: true });
  }
  function dragPriceScale(event: React.PointerEvent<SVGRectElement>) {
    event.preventDefault();
    event.stopPropagation();
    const startY = event.clientY, startScale = priceScale;
    const move = (pointer: PointerEvent) => setPriceScale(Math.max(.5, Math.min(12, startScale * Math.exp((startY - pointer.clientY) * .01))));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up, { once: true });
  }
  const resetView = () => { setPriceScale(1); setPricePan(0); setBarOffset(0); };
  function panChart(event: React.PointerEvent<SVGSVGElement>) {
    if(event.button!==0) return;
    event.preventDefault();
    const rect=event.currentTarget.getBoundingClientRect(), startX=event.clientX, startY=event.clientY, startPan=pricePan, startOffset=barOffset;
    const move=(pointer:PointerEvent)=>{
      setPricePan(startPan+(pointer.clientY-startY)/rect.height*300/254/priceScale);
      setBarOffset(Math.max(0,Math.min(Math.max(0,candles.length-10),startOffset+Math.round((pointer.clientX-startX)/rect.width*820/step))));
    };
    const up=()=>{window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",up);window.removeEventListener("pointercancel",up);};
    window.addEventListener("pointermove",move);window.addEventListener("pointerup",up);window.addEventListener("pointercancel",up);
  }
  return <div className="space-y-2 overflow-hidden" data-swipe-ignore><div className="flex justify-end"><button onClick={resetView} className="rounded border border-border px-2 py-1 text-xs">Reset view</button></div><svg onPointerDown={panChart} onDoubleClick={resetView} viewBox="0 0 820 300" className="w-full touch-none overflow-hidden cursor-grab active:cursor-grabbing" role="img" aria-label="Candlestick chart with draggable stop and target levels">
    {[0,1,2,3,4].map(i => { const p = low + (high - low) * i / 4; return <g key={i}><line x1="0" x2="770" y1={y(p)} y2={y(p)} stroke="currentColor" opacity=".12"/><text x="776" y={y(p)+4} fontSize="10" fill="currentColor" opacity=".7">{p.toPrecision(5)}</text></g>; })}
    <defs><clipPath id={clipId}><rect width="770" height="280"/></clipPath></defs><g clipPath={`url(#${clipId})`}>
    {rows.map((c,i) => { const x = step * (i + .5), color = c.close >= c.open ? "#20b887" : "#ef6464"; return <g key={c.time} data-candle="ohlc"><line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth="1"/><rect x={x-step*.32} y={Math.min(y(c.open),y(c.close))} width={Math.max(1.5,step*.64)} height={Math.max(1,Math.abs(y(c.open)-y(c.close)))} fill={color} stroke={color} strokeWidth=".5"/></g>; })}
    {paths.map(line => <polyline key={line.label} points={line.coordinates} fill="none" stroke={line.color} strokeWidth="1.5"/>)}
    <line x1="0" x2="770" y1={y(shownEntry)} y2={y(shownEntry)} stroke="#60a5fa" strokeDasharray="4 4" pointerEvents="none"/>
    <line x1="0" x2="770" y1={y(shownEntry)} y2={y(shownEntry)} stroke="transparent" strokeWidth="16" pointerEvents={entryEditable ? "stroke" : "none"} className="cursor-ns-resize" onPointerDown={entryEditable ? e=>drag("entry",e) : undefined}/>
    <text x="5" y={y(shownEntry)-5} fill="#60a5fa" fontSize="11" pointerEvents="none">Entry {shownEntry.toPrecision(6)}</text>
    <line onPointerDown={draggable ? e=>drag("stop",e) : undefined} x1="0" x2="770" y1={y(shownStop)} y2={y(shownStop)} stroke="#ef6464" strokeWidth="14" strokeOpacity={draggable ? 0.01 : 0} pointerEvents={draggable ? "stroke" : "none"} className={draggable ? "cursor-ns-resize" : ""}/><line x1="0" x2="770" y1={y(shownStop)} y2={y(shownStop)} stroke="#ef6464" strokeWidth="3" pointerEvents="none"/><text x="5" y={y(shownStop)-5} fill="#ef6464" fontSize="11" pointerEvents="none">SL {(shownStop-shownEntry)*signedQuantity>=0?"+":"−"}{money(Math.abs((shownStop-shownEntry)*signedQuantity))}</text>
    <line onPointerDown={draggable ? e=>drag("target",e) : undefined} x1="0" x2="770" y1={y(shownTarget)} y2={y(shownTarget)} stroke="#20b887" strokeWidth="14" strokeOpacity={draggable ? 0.01 : 0} pointerEvents={draggable ? "stroke" : "none"} className={draggable ? "cursor-ns-resize" : ""}/><line x1="0" x2="770" y1={y(shownTarget)} y2={y(shownTarget)} stroke="#20b887" strokeWidth="3" pointerEvents="none"/><text x="5" y={y(shownTarget)-5} fill="#20b887" fontSize="11" pointerEvents="none">TP {(shownTarget-shownEntry)*signedQuantity>=0?"+":"−"}{money(Math.abs((shownTarget-shownEntry)*signedQuantity))}</text>
    </g><rect x="772" y="0" width="48" height="300" fill="transparent" pointerEvents="all" className="cursor-ns-resize touch-none" onPointerDown={dragPriceScale} onDoubleClick={resetView}><title>Drag the price scale up or down to zoom. Double-click to reset.</title></rect>
  </svg>{momentum && <svg viewBox="0 0 820 130" className="w-full" role="img" aria-label={indicator === "RSI 14" ? "Relative strength index, 14 period" : "Stochastic RSI, K and D lines"}>
    {[indicator === "RSI 14" ? 30 : 20, indicator === "RSI 14" ? 70 : 80].map(level => <g key={level}><line x1="0" x2="770" y1={momentumY(level)} y2={momentumY(level)} stroke="currentColor" strokeDasharray="4 4" opacity=".3"/><text x="776" y={momentumY(level)+4} fontSize="10" fill="currentColor" opacity=".7">{level}</text></g>)}
    {momentumPaths.map(line => <polyline key={line.label} points={line.coordinates} fill="none" stroke={line.color} strokeWidth="2"/>)}
    <text x="6" y="14" fontSize="11" fill="currentColor">{indicator === "RSI 14" ? `RSI 14 · ${latestRsi?.toFixed(1) ?? "warming up"}` : `Stoch RSI · K ${latestK?.toFixed(1) ?? "—"} · D ${latestD?.toFixed(1) ?? "—"}`}</text>
  </svg>}</div>;
}

export function TradingSimulatorPage() {
  const {demo}=useDemo();
  const { data, update } = useAccountWorkspace();
  const venue = activePaperVenue(data.paperLedgers);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2 | 3 | 4>(1);
  const marks = usePaperMarks(data.paperLedgers);
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setInterval] = useState<MarketInterval>("1h");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loadedFor, setLoadedFor] = useState("");
  const [uploadedMarkets, setUploadedMarkets] = useState<Map<string, Candle[]>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [stopOrder, setStopOrder] = useState(false);
  const [quantity, setQuantity] = useState("0.01");
  const [marketPrice, setMarketPrice] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [orderError,setOrderError]=useState("");
  const [levelDrafts, setLevelDrafts] = useState<Partial<Record<Level, string>>>({});
  const [plans, setPlans] = useState<Record<string, TradePlan>>({});
  const [tab, setTab] = usePageTab<"dashboard" | "trade" | "journal" | "backtest">("Papertrading",["dashboard","trade","journal","backtest"],"dashboard");
  const [indicator, setIndicator] = useState<Indicator>(demo?"None":"EMA 20");
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState("");
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [replayStart, setReplayStart] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [chartFullscreen, setChartFullscreen] = useState(false);
  const guards = data.paperTradeGuards as Record<string, Guard> | undefined;
  const id = keyFor(venue, symbol);
  const ledger = data.paperLedgers?.[id] || createPaperLedger(PAPER_CAPITAL);
  const last = candles.at(-1);
  const chartCandles = replayIndex === null ? candles : candles.slice(0, replayIndex + 1);
  const defaultReplayStart = Math.max(0, candles.length - 65);
  const selectedReplayStart = Math.min(replayStart ?? defaultReplayStart, Math.max(0, candles.length - 1));
  const guard = guards?.[id];
  const pending = data.paperPendingEntries?.[id];
  const mark = replayIndex !== null ? (chartCandles.at(-1)?.close ?? 0) : (marketPrice ?? marks.positions.find(p => p.key === id)?.mark ?? last?.close ?? 0);
  const savedPlan = plans[id];
  const plan: TradePlan = savedPlan ? { ...savedPlan, entry: stopOrder && savedPlan.entryEdited ? savedPlan.entry : mark }
    : { entry: mark, stop: mark * .98, target: mark * 1.04 };
  const levels = guard ?? pending ?? plan;
  const pnl = mark > 0 ? paperPnl(ledger, mark) : { unrealized: 0, realized: 0 } as ReturnType<typeof paperPnl>;
  const riskReward = guard && guard.stop !== guard.entry ? Math.abs((guard.target - guard.entry) / (guard.entry - guard.stop)) : 0;
  const isCrypto = ["BTCUSDT", "ETHUSDT", "SOLUSDT"].includes(symbol);
  const isMt5 = (mt5PaperSymbols as readonly string[]).includes(symbol) && !uploadedMarkets.has(symbol);
  const canTrade = replayIndex !== null || isCrypto || uploadedMarkets.has(symbol) || (isMt5 && marketPrice !== null);
  const accountPositions = marks.positions.filter(p => p.key.startsWith(venue + ":"));
  const accountCash = paperAccountCash(data.paperLedgers, venue);
  const accountMarks = Object.fromEntries(marks.positions.map(p=>[p.key, p.key === id && mark > 0 ? mark : p.mark]));
  const buyingPower=paperBuyingPower(data.paperLedgers,id,mark,accountMarks);
  const maxOpenQuantity=mark>0?buyingPower/mark:0;
  const equity = accountCash + accountPositions.reduce((sum, p) => sum + p.ledger.units * accountMarks[p.key], 0);
  const accountValue = equity - accountCash;
  const accountRealized = accountPositions.reduce((sum, p) => sum + p.realized, 0);
  const accountRunning = accountPositions.reduce((sum, p) => sum + (p.key === id && mark > 0 ? pnl.unrealized : p.unrealized), 0);
  const venueHistory = Object.entries(data.paperLedgers || {})
    .filter(([accountKey]) => accountKey.startsWith(venue + ":"))
    .flatMap(([accountKey, account]) => {
      const { results } = paperFillResults(account);
      return account.fills.map((fill, index) => ({ ...fill, symbol: accountKey.slice(venue.length + 1), profit: results[index] }));
    }).sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  const archivedPositions = marks.positions.filter(p => !p.key.startsWith(venue + ":") && p.ledger.fills.length > 0);
  function closeArchivedPosition(key: string) {
    const position = archivedPositions.find(p=>p.key===key);
    if (!position || !position.mark || !position.ledger.units) return;
    try {
      const next = applyPaperFill(position.ledger, { side: position.ledger.units > 0 ? "Sell" : "Buy",
        quantity: Math.abs(position.ledger.units), price: position.mark, time: new Date().toISOString(), kind:"Manual", model:"Close" });
      update({ paperLedgers: { ...data.paperLedgers, [key]: next },
        paperTradeGuards: Object.fromEntries(Object.entries(data.paperTradeGuards || {}).filter(([id])=>id!==key)) });
      setMessage("Archived paper position closed at the displayed mark.");
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Could not close archived position."); }
  }

  useEffect(() => { setLevelDrafts({}); setReplayIndex(null); setReplayPlaying(false); setReplayStart(null); }, [id, interval]);
  useEffect(() => { if (tab !== "trade") setReplayPlaying(false); }, [tab]);

  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError(""); setLoadedFor(""); setCandles([]);
    if(demo){const sample=demoCandles(symbol,interval,5000,Date.parse(demoDate()+"T23:00:00Z"));setCandles(sample);setMarketPrice(sample.at(-1)?.close??null);setLoadedFor(`${symbol}:${interval}`);setLoading(false);return ()=>controller.abort();}
    const imported = uploadedMarkets.get(symbol);
    if (imported) { setCandles(imported); setLoadedFor(`${symbol}:${interval}`); setMarketPrice(imported.at(-1)?.close ?? null); setLoading(false); return () => controller.abort(); }
    if (isMt5) {
      setMarketPrice(null);
      void loadMt5PaperMarket(symbol, interval, controller.signal).then(data=>{
        if (!controller.signal.aborted) { setCandles(data.candles); setMarketPrice(data.price); setLoadedFor(`${symbol}:${interval}`); }
      }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"MT5 data unavailable.");})
        .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
      return () => controller.abort();
    }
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
  }, [symbol, interval, uploadedMarkets, isCrypto, isMt5, tab, demo]);

  useEffect(() => {
    let active = true;
    void loadOpenTickEngine().then(() => { if (active) { setEngineReady(true); setEngineError(""); } })
      .catch(e => { if (active) setEngineError(e instanceof Error ? e.message : "Chart engine could not load."); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (demo || tab !== "trade" || replayIndex !== null) return;
    if (!isCrypto && !isMt5) return;
    let closing = false;
    const checkPrice = async () => {
      try {
        let price: number;
        if (isMt5) {
          const data=await loadMt5PaperMarket(symbol,interval);
          if (data.price===null) {setMarketPrice(null); return;}
          price=data.price;
          setCandles(data.candles);
        } else {
          const response = await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`);
          if (!response.ok) throw Error("Ticker unavailable.");
          price = Number((await response.json()).price);
        }
        if (!Number.isFinite(price) || price <= 0) throw Error("Invalid ticker.");
        setMarketPrice(price);
        if (pending && !pending.replayTime && Math.abs(ledger.units) < 1e-10) {
          const side = pending.side || "Buy";
          const hit = entryTriggered(side, pending.kind, pending.entry, price);
          if (hit && !closing) {
            closing = true;
            try {
              if (!validPaperLevels(side, price, pending.stop, pending.target)) throw Error("Entry moved beyond the configured stop or target. Cancel and review the order.");
              const next = applyAccountPaperFill(data.paperLedgers, id, { side, quantity: pending.quantity, price, time: new Date().toISOString(), kind: pending.kind, model: "Close" }, accountMarks, { allowShort: side === "Sell" });
              update({ paperLedgers: { ...data.paperLedgers, [id]: next }, paperTradeGuards: { ...data.paperTradeGuards, [id]: { entry: price, quantity: pending.quantity, stop: pending.stop, target: pending.target, side } }, paperPendingEntries: Object.fromEntries(Object.entries(data.paperPendingEntries || {}).filter(([key]) => key !== id)) });
              setStopOrder(false);setMessage("Planned paper entry filled at the current quote.");
            } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Paper entry could not be filled."); }
            return;
          }
        }
        if (!guard || guard.replayTime || Math.abs(ledger.units) < 1e-10 || closing) return;
        const short = ledger.units < 0;
        const stopHit = short ? price >= guard.stop : price <= guard.stop, targetHit = short ? price <= guard.target : price >= guard.target;
        if (!stopHit && !targetHit) return;
        closing = true;
        const fillPrice = stopHit ? guard.stop : guard.target;
        const next = applyAccountPaperFill(data.paperLedgers, id, { side: short ? "Buy" : "Sell", quantity: Math.min(guard.quantity, Math.abs(ledger.units)), price: fillPrice, time: new Date().toISOString(), kind: "Manual", model: "Close" }, accountMarks);
        update({ paperLedgers: { ...data.paperLedgers, [id]: next }, paperTradeGuards: Object.fromEntries(Object.entries(data.paperTradeGuards || {}).filter(([key]) => key !== id)) });
        setMessage(`Paper position closed at ${money(fillPrice)} (${stopHit ? "stop loss" : "target"}).`);
      } catch { if (isMt5) setMarketPrice(null); }
    };
    void checkPrice();
    const timer = window.setInterval(() => void checkPrice(), isMt5 ? 30000 : 5000);
    return () => window.clearInterval(timer);
  }, [symbol, interval, tab, id, guard?.stop, guard?.target, guard?.quantity, pending, ledger.units, ledger.fills.length, isCrypto, isMt5, replayIndex]);

  useEffect(() => {
    if (!replayPlaying || replayIndex === null) return;
    if (replayIndex >= candles.length - 1) { setReplayPlaying(false); return; }
    const timer = window.setInterval(() => setReplayIndex(index => index === null || index >= candles.length - 1 ? index : index + 1), replayDelay(replaySpeed));
    return () => window.clearInterval(timer);
  }, [replayPlaying, replayIndex, candles.length, replaySpeed]);

  useEffect(() => {
    const candle = replayIndex === null ? undefined : candles[replayIndex];
    if (candle && pending?.replayTime && Date.parse(candle.time) > Date.parse(pending.replayTime) && !ledger.units) {
      const side = pending.side || "Buy";
      const extreme = side === "Buy" ? (pending.kind === "Limit" ? candle.low : candle.high) : (pending.kind === "Limit" ? candle.high : candle.low);
      if (entryTriggered(side, pending.kind, pending.entry, extreme)) {
        const price = pending.entry;
        if (!validPaperLevels(side, price, pending.stop, pending.target)) return;
        try {
          const next = applyAccountPaperFill(data.paperLedgers, id, { side, quantity: pending.quantity, price, time: candle.time, kind: pending.kind, model: "Candle range" }, accountMarks, { allowShort: side === "Sell" });
          update({ paperLedgers: { ...data.paperLedgers, [id]: next },
            paperTradeGuards: { ...data.paperTradeGuards, [id]: { entry: price, quantity: pending.quantity, stop: pending.stop, target: pending.target, side, replayTime: candle.time } },
            paperPendingEntries: Object.fromEntries(Object.entries(data.paperPendingEntries || {}).filter(([key]) => key !== id)) });
          setStopOrder(false);setMessage("Replay entry filled.");
        } catch (cause) { setMessage(cause instanceof Error ? cause.message : "Replay entry could not be filled."); }
      }
    }
    if (!candle || !guard?.replayTime || Date.parse(candle.time) <= Date.parse(guard.replayTime) || !ledger.units) return;
    const short = ledger.units < 0;
    const stopHit = short ? candle.high >= guard.stop : candle.low <= guard.stop;
    const targetHit = short ? candle.low <= guard.target : candle.high >= guard.target;
    if (!stopHit && !targetHit) return;
    const price = stopHit ? guard.stop : guard.target;
    const next = applyAccountPaperFill(data.paperLedgers, id, { side: short ? "Buy" : "Sell", quantity: Math.abs(ledger.units), price, time: candle.time, kind: "Manual", model: "Candle range" }, accountMarks);
    update({ paperLedgers: { ...data.paperLedgers, [id]: next }, paperTradeGuards: Object.fromEntries(Object.entries(data.paperTradeGuards || {}).filter(([key]) => key !== id)) });
    setMessage(stopHit ? "Replay stop loss hit." : "Replay target hit.");
  }, [replayIndex, candles, guard, pending, ledger, id, data.paperLedgers, data.paperTradeGuards, data.paperPendingEntries, update]);

  useEffect(() => {
    if (!chartFullscreen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setChartFullscreen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [chartFullscreen]);

  function trade(side: "Buy" | "Sell") {
    if(demo)return;
    setOrderError("");
    if (!last || !mark || !canTrade || loadedFor !== symbol + ":" + interval) return;
    const qty = Number(quantity);
    try {
      if (!Number.isFinite(qty) || qty <= 0) throw Error("Enter a quantity greater than zero.");
      const closing = (ledger.units > 0 && side === "Sell") || (ledger.units < 0 && side === "Buy");
      if (closing && qty > Math.abs(ledger.units)) throw Error("Quantity exceeds the open position.");
      if (!closing && pending) throw Error("Cancel the pending entry before opening another position.");
      let stop = guard&&!plan.levelsEdited?guard.stop:plan.stop, target = guard&&!plan.levelsEdited?guard.target:plan.target;
      if (!closing && side === "Sell" && !plan.levelsEdited && stop < plan.entry && target > plan.entry) {
        stop = 2 * plan.entry - stop; target = 2 * plan.entry - target;
      }
      if (!closing && !validPaperLevels(side, plan.entry, stop, target))
        throw Error("Set SL and TP below/above entry for Buy, or above/below entry for Sell.");
      if (!closing && stopOrder) {
        if(Math.abs(ledger.units)>1e-10)throw Error("Turn off Stop order to add to the current position.");
        if(qty*plan.entry>paperBuyingPower(data.paperLedgers,id,plan.entry,accountMarks))throw Error("Insufficient shared paper buying power.");
        if (!plan.entryEdited || (side === "Buy" ? plan.entry <= mark : plan.entry >= mark)) throw Error("For a Buy stop, set Entry above the current price. For a Sell stop, set it below.");
        if (!isCrypto && !isMt5 && replayIndex === null) throw Error("Pending entries require a live quote or replay.");
        update({ paperPendingEntries: { ...data.paperPendingEntries, [id]: { entry: plan.entry, stop, target, quantity: qty,
          side, kind: "Stop", replayTime: replayIndex === null ? undefined : candles[replayIndex]?.time } } });
        setMessage("Paper entry pending until the configured price is reached."); return;
      }
      if (!closing && !validPaperLevels(side, mark, stop, target)) throw Error("Adjust SL and TP around the current price.");
      const replayTime = replayIndex === null ? undefined : candles[replayIndex]?.time;
      const next = applyAccountPaperFill(data.paperLedgers, id, { side, quantity: qty, price: mark, time: replayTime || new Date().toISOString(), kind: "Manual", model: "Close" }, accountMarks, { allowShort: side === "Sell" && !closing });
      const nextGuards = { ...(data.paperTradeGuards || {}) };
      if (!closing) nextGuards[id] = { entry: paperPnl(next,mark).averageEntry, quantity: Math.abs(next.units), stop, target, side, replayTime };
      else if (Math.abs(next.units) > 1e-10 && nextGuards[id]) nextGuards[id] = { ...nextGuards[id], quantity: Math.abs(next.units) };
      else delete nextGuards[id];
      update({ paperLedgers: { ...data.paperLedgers, [id]: next }, paperTradeGuards: nextGuards });
      setMessage(side + " simulated. No real order was sent.");
    } catch (e) { const text=e instanceof Error?e.message:"Order unavailable";setMessage(text);setOrderError(/quantity|units|cash|equity|buying power/i.test(text)?"Quantity exceeded":"Order unavailable"); }
  }
  function exitTrade() {
    if (!last || loadedFor !== symbol + ":" + interval || !mark || !canTrade || Math.abs(ledger.units) < 1e-10) return;
    try {
      const next = applyAccountPaperFill(data.paperLedgers, id, { side: ledger.units > 0 ? "Sell" : "Buy", quantity: Math.abs(ledger.units), price: mark, time: replayIndex === null ? new Date().toISOString() : (candles[replayIndex]?.time || new Date().toISOString()), kind: "Manual", model: "Close" }, accountMarks);
      update({ paperLedgers: { ...data.paperLedgers, [id]: next }, paperTradeGuards: Object.fromEntries(Object.entries(data.paperTradeGuards || {}).filter(([key]) => key !== id)) });
      setMessage("Exit Trade simulated. No real order was sent.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Paper position could not be closed."); }
  }
  function startReplay() { setReplayIndex(selectedReplayStart); setReplayPlaying(true); }
  function endReplay() {
    if (guard?.replayTime && Math.abs(ledger.units) > 1e-10) { setReplayPlaying(false); setMessage("Exit the replay position before ending replay."); return; }
    setReplayIndex(null); setReplayPlaying(false);
  }
  function stepReplay(direction: -1 | 1) {
    setReplayPlaying(false);
    setReplayIndex(current => Math.max(0, Math.min(candles.length - 1, (current ?? selectedReplayStart) + direction)));
  }
  function moveLevel(which: Level, price: number) {
    if (!Number.isFinite(price) || price <= 0) return;
    if (pending) { setMessage("Cancel the pending entry to edit its levels."); return; }
    if (guard) {
      if (which === "entry") { setMessage("A filled entry price cannot be changed."); return; }
      const short = guard.side === "Sell" || ledger.units < 0;
      if ((which === "stop" && (short ? price <= guard.entry : price >= guard.entry)) || (which === "target" && (short ? price >= guard.entry : price <= guard.entry))) { setMessage("Stop and target must remain on opposite sides of entry."); return; }
      update({ paperTradeGuards: { ...guards, [id]: { ...guard, [which]: price } } });
    } else setPlans(current => ({ ...current, [id]: { ...plan, [which]: price, ...(which === "entry" ? { entryEdited: true } : { levelsEdited: true }) } }));
  }
  const tabs = [
    ["dashboard", "Dashboard"], ["trade", "Paper Trade"], ["journal", "Journal"], ["backtest", "Backtest"],
  ] as const;
  const swipe = useTabSwipe(tabs.map(([value])=>value), tab, setTab);
  const symbolSelect = (label: string) => <label className="trade-field text-sm">{label}<select value={symbol} onChange={e=>setSymbol(e.target.value)} className="rounded-md border border-border bg-background px-3 py-2"><optgroup label="Binance crypto">{["BTCUSDT","ETHUSDT","SOLUSDT"].map(x=><option key={x}>{x}</option>)}</optgroup><optgroup label="MT5 broker · read-only data">{mt5PaperSymbols.map(x=><option key={x}>{x}</option>)}</optgroup>{[...uploadedMarkets.keys()].filter(x=>!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(x)&&!(mt5PaperSymbols as readonly string[]).includes(x)).map(x=><option key={x}>{x}</option>)}</select></label>;
  const pnlTone = (value: number) => value < 0 ? "text-loss" : "text-profit";

  return <div {...swipe} className="tab-swipe-page min-w-0 space-y-4">
    {demo&&<p className="text-xs text-info">Sample paper account and synthetic candles · read only.</p>}
    <nav aria-label="Papertrading sections" className="segmented-control paper-section-tabs swipe-tabs border-b border-border">{tabs.map(([value,label])=><button key={value} type="button" onClick={()=>setTab(value)} aria-current={tab===value?"page":undefined} className={`shrink-0 whitespace-nowrap px-3 py-2.5 text-sm ${tab===value?"border-b-2 border-primary font-semibold":"text-muted-foreground"}`}>{label}</button>)}</nav>

    {tab === "dashboard" && <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h2 className="text-sm font-semibold sm:text-base">Paper account overview</h2><p className="mt-1 text-sm text-muted-foreground">{symbol} · {loading?"Updating market mark…":`Mark ${money(mark)}`}</p></div><button onClick={()=>setTab("trade")} className="shrink-0 whitespace-nowrap rounded-md bg-primary px-2 py-1.5 text-[10px] font-semibold text-primary-foreground sm:px-4 sm:py-2 sm:text-sm">Open paper trade</button></div>
        <SummaryCards columns="lg:grid-cols-4" items={[{label:"Account equity",value:money(equity),color:"text-sky-400"},{label:"Position value",value:money(accountValue),color:"text-sky-400"},{label:"Realized P&L",value:money(accountRealized),color:pnlTone(accountRealized)},{label:"Running P&L",value:money(accountRunning),color:pnlTone(accountRunning)}]}/>
      </section>
      <section className="rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Open positions</h2>
        {accountPositions.some(p=>Math.abs(p.ledger.units)>1e-10) ? <div className="mt-3 divide-y divide-border">
          {accountPositions.filter(p=>Math.abs(p.ledger.units)>1e-10).map(p=><div key={p.key} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div><strong>{p.symbol}</strong><p className="text-xs text-muted-foreground">{p.ledger.units > 0 ? "Long" : "Short"} - {money(Math.abs(p.ledger.units))} @ {money(p.averageEntry)}</p></div>
            <div><span className="text-xs text-muted-foreground">Running P&L{!p.isLive && p.key!==id ? " · last saved mark" : ""}</span><p className={pnlTone(p.key===id ? pnl.unrealized : p.unrealized)}>{money(p.key===id ? pnl.unrealized : p.unrealized)}</p></div>
            <button onClick={()=>{setSymbol(p.symbol);setTab("trade");}} className="rounded-md border border-border px-3 py-2 text-xs">View trade</button>
          </div>)}
        </div> : <p className="mt-2 text-sm text-muted-foreground">No open paper positions.</p>}
        <p className="mt-2 text-xs text-muted-foreground">Imported symbols use the last saved fill when a live quote is unavailable.</p>
      </section>
      <section className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Recent paper activity</h2><button onClick={()=>setTab("journal")} className="text-sm text-primary">View trade history</button></div>{venueHistory.length?<div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="py-2">Trade</th><th className="py-2 text-right">Profit</th><th className="py-2 text-right">Date &amp; time</th></tr></thead><tbody className="divide-y divide-border">{venueHistory.slice(0,5).map((fill,index)=><tr key={`${fill.symbol}-${fill.time}-${index}`}><td className="py-2"><strong>{fill.symbol}</strong> · <span className={fill.side==="Buy"?"text-profit":"text-loss"}>{fill.side}</span> · {money(fill.quantity)} @ {money(fill.price)}</td><td className={`px-3 py-2 text-right tabular-nums ${fill.profit===null?"text-muted-foreground":pnlTone(fill.profit)}`}>{fill.profit===null?"—":money(fill.profit)}</td><td className="py-2 text-right text-xs text-muted-foreground">{new Date(fill.time).toLocaleString()}</td></tr>)}</tbody></table></div>:<p className="mt-2 text-sm text-muted-foreground">No paper trades yet.</p>}</section>
    </div>}

    {tab === "trade" && <div className="grid min-w-0 items-start gap-4 lg:items-stretch lg:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="min-w-0 rounded-xl border border-border bg-card p-4"><div className="mb-3 flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center">{symbolSelect("Symbol")}<label className="trade-field text-sm">Timeframe <select value={interval} onChange={e=>setInterval(e.target.value as MarketInterval)} className="rounded-md border border-border bg-background px-3 py-2">{marketIntervals.map(x=><option key={x}>{x}</option>)}</select></label><label className="trade-field text-sm">Indicator <select value={indicator} onChange={e=>setIndicator(e.target.value as Indicator)} className="rounded-md border border-border bg-background px-3 py-2">{["None","EMA 20","SMA 20","Bollinger Bands","VWAP","RSI 14","Stochastic RSI"].map(x=><option key={x} value={x}>{x==="None"?"Candlesticks only":x}</option>)}</select></label><details className="rounded-md border border-border px-3 py-2 text-xs"><summary className="cursor-pointer">Advanced · import CSV (optional)</summary><p className="mt-2 max-w-sm text-muted-foreground">Only use this if you already have historical candle data for another symbol. Crypto and connected MT5 symbols load automatically; you can skip this.</p><label className="mt-2 inline-block cursor-pointer rounded-md border border-border px-3 py-2">Choose candle CSV<input disabled={demo} type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const parsed=parseMarketCsv(await file.text());setUploadedMarkets(current=>new Map([...current,...parsed]));const imported=[...parsed.keys()][0];if(imported){setSymbol(imported);setCandles(parsed.get(imported)||[]);}setError("");}catch(err){setError(err instanceof Error?err.message:"Could not read candle CSV.");}e.target.value="";}}/></label><p className="mt-2 text-muted-foreground">Get crypto candles from <a className="text-primary underline" href="https://data.binance.vision/" target="_blank" rel="noreferrer">Binance historical data</a>, or export bars from your MT5 terminal. Add headers and format as: symbol,time,open,high,low,close,volume (time in ISO 8601).</p></details><span className="text-xs text-muted-foreground">{loading?"Loading…":mark?`${demo?"Demo candle price":"Paper mark"} ${money(mark)} · ${demo?"synthetic sample":isCrypto?"Binance":isMt5?"MT5 midpoint":"imported CSV"}`:""}</span></div>
        <div className={chartFullscreen ? "fixed inset-0 z-[100] overflow-y-auto bg-background p-4" : "relative"}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Running P&amp;L <strong className={`ml-1 ${Math.abs(ledger.units)>1e-10?pnlTone(pnl.unrealized):"text-muted-foreground"}`}>{Math.abs(ledger.units)>1e-10?money(pnl.unrealized):"—"}</strong></p><button onClick={()=>setChartFullscreen(value=>!value)} className="rounded-md border border-border px-3 py-1.5 text-xs">{chartFullscreen?"Exit Full Screen":"Full Screen"}</button></div>
          {error?<p role="alert" className="py-16 text-center text-sm text-loss">{error}</p>:<CandleChart candles={chartCandles} entry={levels.entry} stop={levels.stop} target={levels.target} indicator={indicator} draggable={!demo && Boolean(last) && !pending} entryEditable={Boolean(last) && !guard && !pending && stopOrder} signedQuantity={ledger.units || (Number(quantity)||0)*(levels.stop>levels.entry?-1:1)} onLevel={moveLevel}/>}
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs text-muted-foreground">{indicator==="None"?"Candlesticks":indicator} · Chart</span>
            <div role="group" aria-label="Replay controls" className="flex items-center gap-1">
              {replayIndex!==null && <button type="button" title="Previous candle" aria-label="Previous candle" disabled={replayIndex<=0} onClick={()=>stepReplay(-1)} className="grid size-9 place-items-center rounded-md border border-border disabled:opacity-40"><SkipBack className="size-4"/></button>}
              <button type="button" title={replayPlaying?"Pause replay":"Start replay"} aria-label={replayPlaying?"Pause replay":"Start replay"} disabled={candles.length<2} onClick={()=>{if(replayIndex===null){startReplay();return;} if(!replayPlaying&&replayIndex>=candles.length-1)setReplayIndex(selectedReplayStart);setReplayPlaying(!replayPlaying);}} className="grid size-9 place-items-center rounded-md bg-primary text-primary-foreground disabled:opacity-40">{replayPlaying?<Pause className="size-4"/>:<Play className="size-4"/>}</button>
              {replayIndex!==null && <><button type="button" title="Next candle" aria-label="Next candle" disabled={replayIndex>=candles.length-1} onClick={()=>stepReplay(1)} className="grid size-9 place-items-center rounded-md border border-border disabled:opacity-40"><SkipForward className="size-4"/></button><button type="button" title="End replay" aria-label="End replay" onClick={endReplay} className="grid size-9 place-items-center rounded-md border border-border"><Square className="size-4"/></button></>}
            </div>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">Speed <select aria-label="Replay speed" value={replaySpeed} onChange={e=>setReplaySpeed(Number(e.target.value) as 1|2|3|4)} className="rounded-md border border-border bg-background px-2 py-1.5">{[1,2,3,4].map(speed=><option key={speed} value={speed}>{speed}x</option>)}</select></label>
            <label className="flex min-w-40 flex-1 items-center gap-2 text-xs text-muted-foreground">{replayIndex===null?"Start from candle":"Replay candle"}<input aria-label={replayIndex===null?"Replay start candle":"Replay candle"} type="range" min="0" max={Math.max(0,candles.length-1)} value={replayIndex??selectedReplayStart} disabled={candles.length<2||replayIndex===null} onChange={event=>{const value=Number(event.target.value);if(replayIndex===null)setReplayStart(value);else{setReplayPlaying(false);setReplayIndex(value);}}} className="min-w-20 flex-1"/><span className="tabular-nums">{(replayIndex??selectedReplayStart)+1} / {candles.length}</span></label>
          </div>

        </div>
      </section>
      <section className="flex h-full min-w-0 flex-col rounded-xl border border-border bg-card p-4"><h2 className="font-semibold">Paper account · {symbol}</h2><SummaryCards columns="" items={[{label:"Account equity",value:money(equity),color:"text-sky-400"},{label:"Open units · symbol",value:money(ledger.units),color:"text-sky-400"},{label:"Realized P&L",value:money(accountRealized),color:pnlTone(accountRealized)},{label:"Running P&L",value:money(accountRunning),color:pnlTone(accountRunning)}]}/>

      <div className="mt-4 grid grid-cols-2 items-end gap-3">
        <label className="text-xs text-muted-foreground">Quantity<input aria-label="Paper quantity" disabled={demo} value={quantity} onChange={e=>setQuantity(e.target.value)} type="number" min="0" step="any" className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-2 text-sm"/></label>
        {(["entry","stop","target"] as const).map(level=><label key={level} className="text-xs text-muted-foreground">{level==="entry"?"Entry":level==="stop"?"Stop Loss":"Take Profit"}
          <input aria-label={level==="entry"?"Entry price":level==="stop"?"Stop loss price":"Take profit price"} type="number" min="0.00000001" step="any" disabled={demo || Boolean(pending)||(level==="entry"&&(Boolean(guard)||!stopOrder))} value={levelDrafts[level]??String(Number(levels[level].toPrecision(10)))}
            onChange={event=>setLevelDrafts(current=>({...current,[level]:event.target.value}))} onBlur={()=>{const draft=levelDrafts[level];if(draft!==undefined)moveLevel(level,Number(draft));setLevelDrafts(current=>({...current,[level]:undefined}));}}
            className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-2 text-sm"/>
        </label>)}

      </div>
      <div className="mt-3 flex items-center gap-2"><ShieldCheck className="size-3.5 text-info"/><span className="text-xs text-muted-foreground">Stop order</span><button type="button" role="switch" aria-label="Stop order" aria-checked={stopOrder} disabled={demo || Boolean(pending)} onClick={()=>setStopOrder(value=>!value)} className={`relative h-5 w-9 rounded-full transition-colors disabled:opacity-50 ${stopOrder?"bg-sky-500":"bg-muted"}`}><span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-transform ${stopOrder?"left-0.5 translate-x-4":"left-0.5"}`}/></button><span className="text-xs text-muted-foreground">{stopOrder?"Wait for entry price":"Market · current price"}</span></div>
      <p className="mt-2 text-[11px] text-muted-foreground">Buying power <span className="text-info">{money(buyingPower)}</span> · Max new quantity <span className="text-info">{maxOpenQuantity.toLocaleString("en-IN",{maximumFractionDigits:8})}</span></p>
      {orderError&&<p role="alert" className="mt-3 text-xs font-semibold text-loss">{orderError}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button disabled={demo || !last || !canTrade} onClick={()=>trade("Buy")} className="rounded-md bg-profit px-5 py-2 font-semibold text-white disabled:opacity-50">Buy</button>
        <button disabled={demo || !last || !canTrade} onClick={()=>trade("Sell")} className="rounded-md border border-loss px-5 py-2 font-semibold text-loss disabled:opacity-50">Sell</button>
        <button disabled={demo || !last || !canTrade || Math.abs(ledger.units)<1e-10} onClick={exitTrade} className="rounded-md bg-loss px-5 py-2 font-semibold text-white disabled:opacity-50">Exit</button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {pending && <button type="button" onClick={()=>{update({paperPendingEntries:Object.fromEntries(Object.entries(data.paperPendingEntries||{}).filter(([key])=>key!==id))});setMessage("Pending paper entry cancelled.");}} className="rounded-md border border-border px-3 py-2 text-xs">Cancel pending entry</button>}
      </div>
      <footer className="mt-auto space-y-2 pt-5">{isMt5 && marketPrice===null && candles.length>0 && replayIndex===null && <p role="status" className="mt-2 text-xs text-warning">No recent broker quote. Start replay to practice with the saved candles.</p>}<p className="text-xs text-muted-foreground">Quantity is in underlying units, not MT5 lots. Set SL below and TP above entry for Buy. Reverse the levels for Sell. Default levels mirror automatically for Sell.</p>
      <p role="status" className="mt-2 min-h-5 text-xs text-muted-foreground">{message || "All orders are simulated in this account."}</p></footer></section>
    </div>}

    {tab === "journal" && <section className="rounded-xl border border-border bg-card p-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">Paper trade journal</h2><p className="mt-1 text-sm text-muted-foreground">All saved paper fills for this account, across symbols. No real orders are included.</p></div><span className="text-sm text-muted-foreground">{venueHistory.length} fills</span></div>{venueHistory.length?<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-border text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Date &amp; time</th><th className="px-3 py-2 font-medium">Symbol</th><th className="px-3 py-2 font-medium">Side</th><th className="px-3 py-2 text-right font-medium">Quantity</th><th className="px-3 py-2 text-right font-medium">Profit</th><th className="px-3 py-2 text-right font-medium">Fill price</th><th className="px-3 py-2 text-right font-medium">Value</th></tr></thead><tbody className="divide-y divide-border">{venueHistory.map((fill,index)=><tr key={`${fill.symbol}-${fill.time}-${index}`}><td className="px-3 py-3 text-muted-foreground">{new Date(fill.time).toLocaleString()}</td><td className="px-3 py-3 font-medium">{fill.symbol}</td><td className={`px-3 py-3 font-medium ${fill.side==="Buy"?"text-profit":"text-loss"}`}>{fill.side}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.quantity)}</td><td className={`px-3 py-3 text-right font-medium tabular-nums ${fill.profit===null?"text-muted-foreground":pnlTone(fill.profit)}`}>{fill.profit===null?"—":money(fill.profit)}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.price)}</td><td className="px-3 py-3 text-right tabular-nums">{money(fill.quantity*fill.price)}</td></tr>)}</tbody></table></div>:<div className="mt-4 rounded-lg border border-dashed border-border p-8 text-center"><p className="font-medium">Your trade history is empty</p><p className="mt-1 text-sm text-muted-foreground">Paper fills from the Paper Trade section will appear here.</p><button onClick={()=>setTab("trade")} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Go to Paper Trade</button></div>}</section>}

    {tab === "journal" && archivedPositions.length > 0 && <details className="rounded-xl border border-border bg-card p-4">
      <summary className="cursor-pointer text-sm font-semibold">Previous paper records</summary>
      <p className="mt-2 text-xs text-muted-foreground">Older account records are preserved here. Open positions can be closed at the displayed quote or last saved fill when a quote is unavailable.</p>
      {archivedPositions.map(p=><div key={p.key} className="mt-3 border-t border-border pt-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><strong>{p.symbol}</strong>
          {Math.abs(p.ledger.units)>1e-10 && <button onClick={()=>closeArchivedPosition(p.key)} className="rounded-md border border-border px-3 py-1.5">Close archived position · {money(p.mark)}</button>}
        </div>
        {p.ledger.fills.map((fill,i)=><p key={i} className="mt-1 text-xs text-muted-foreground">{new Date(fill.time).toLocaleString()} · {fill.side} {money(fill.quantity)} @ {money(fill.price)}</p>)}
      </div>)}
      <p role="status" className="mt-2 text-xs text-muted-foreground">{message}</p>
    </details>}
    {tab === "backtest" && <><div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">{symbolSelect("Backtest symbol")}<label className="trade-field text-sm">Timeframe <select value={interval} onChange={e=>setInterval(e.target.value as MarketInterval)} className="rounded-md border border-border bg-background px-3 py-2">{marketIntervals.map(x=><option key={x}>{x}</option>)}</select></label><span className="text-xs text-muted-foreground">{loading?"Loading up to 5,000 recent candles…":demo?`${candles.length} synthetic sample candles ready`:uploadedMarkets.has(symbol)?`${candles.length} imported candles ready`:`${candles.length} recent closed candles loaded automatically`}</span>{error&&<span role="alert" className="text-sm text-loss">{error}</span>}</div><SimpleBacktestPanel symbol={`${venue} · ${symbol}`} candles={candles} loading={loading}/></>}
  </div>;
}
