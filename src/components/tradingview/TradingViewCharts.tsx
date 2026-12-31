import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Activity, CandlestickChart, CircleHelp, Maximize2, Minimize2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAccess } from "@/components/access/AccessContext";

type Plan = "Free" | "Pro" | "Elite";
type ChartSettings = { symbol: string; interval: string; indicators: string[] };
const plans: { name: Plan; charts: number; note: string }[] = [
  { name: "Free", charts: 1, note: "1 chart" },
  { name: "Pro", charts: 2, note: "2 charts" },
  { name: "Elite", charts: 6, note: "6 charts" },
];
const symbols = [
  ["NASDAQ:AAPL", "Apple · NASDAQ"],
  ["NASDAQ:NVDA", "NVIDIA · NASDAQ"],
  ["NASDAQ:TSLA", "Tesla · NASDAQ"],
  ["OANDA:XAUUSD", "Gold · OANDA"],
  ["FX:EURUSD", "EUR/USD · FX"],
  ["BINANCE:BTCUSDT", "Bitcoin · Binance"],
  ["NSE:NIFTY", "NIFTY 50 · NSE"],
  ["NSE:RELIANCE", "Reliance Industries · NSE"], ["NSE:TCS", "Tata Consultancy Services · NSE"], ["NSE:HDFCBANK", "HDFC Bank · NSE"],
  ["NSE:ICICIBANK", "ICICI Bank · NSE"], ["NSE:INFY", "Infosys · NSE"], ["NSE:SBIN", "State Bank of India · NSE"],
  ["NSE:BHARTIARTL", "Bharti Airtel · NSE"], ["NSE:ITC", "ITC · NSE"], ["NSE:LT", "Larsen & Toubro · NSE"],
  ["NSE:AXISBANK", "Axis Bank · NSE"], ["NSE:KOTAKBANK", "Kotak Mahindra Bank · NSE"], ["NSE:MARUTI", "Maruti Suzuki · NSE"],
  ["NSE:TATAMOTORS", "Tata Motors · NSE"], ["NSE:ADANIENT", "Adani Enterprises · NSE"], ["NSE:BAJFINANCE", "Bajaj Finance · NSE"],
] as const;
const intervals = [
  ["1", "1 minute"], ["5", "5 minutes"], ["15", "15 minutes"], ["60", "1 hour"],
  ["240", "4 hours"], ["D", "1 day"], ["W", "1 week"],
] as const;

function TradingViewEmbed({ symbol, interval, indicators }: ChartSettings) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setStatus("loading");
    container.replaceChildren();

    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.cssText = "height:100%;width:100%";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.textContent = JSON.stringify({
      autosize: true,
      symbol,
      interval,
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      allow_symbol_change: true,
      calendar: false,
      gridColor: "rgba(0, 0, 0, 0)",
      studies: indicators.map(id=>id==="MAExp@tv-basicstudies"?{id,inputs:{length:44}}:{id}),
      studies_overrides: {"moving average exponential.length":44},
      overrides:{"paneProperties.vertGridProperties.visible":false,"paneProperties.horzGridProperties.visible":false},
      hide_side_toolbar: true,
      hide_top_toolbar: false,
      hide_legend: true,
      hide_volume: false,
      save_image: false,
      withdateranges: true,
      support_host: "https://www.tradingview.com",
    });

    let iframeTimer: number | undefined;
    const observer = new MutationObserver(() => {
      if (container.querySelector("iframe")) {
        setStatus("ready");
        if (iframeTimer) window.clearTimeout(iframeTimer);
      }
    });
    observer.observe(container, { childList: true, subtree: true });
    script.onerror = () => setStatus("error");
    container.append(widget, script);
    iframeTimer = window.setTimeout(() => {
      if (!container.querySelector("iframe")) setStatus("error");
    }, 16000);

    return () => {
      observer.disconnect();
      if (iframeTimer) window.clearTimeout(iframeTimer);
      container.replaceChildren();
    };
  }, [symbol, interval, indicators.join(","), revision]);

  return <div className="relative h-[300px] w-full overflow-hidden bg-[#0f172a] sm:h-[340px] xl:h-[370px]">
    <button type="button" onClick={()=>setRevision(value=>value+1)} aria-label="Close chart search" title="Close chart search" className="absolute right-2 top-12 z-20 grid size-8 place-items-center rounded-md border border-border bg-card text-foreground shadow hover:bg-surface-alt"><X className="size-4"/></button>
    <div ref={containerRef} className="tradingview-widget-container h-full w-full" />
    {status !== "ready" && <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0f172a] px-5 text-center">
      {status === "loading" ? <><Activity className="size-6 animate-pulse text-primary" /><span className="text-sm font-medium">Loading TradingView chart…</span></> : <><CandlestickChart className="size-7 text-muted-foreground" /><span className="text-sm font-medium">{symbol}</span><span className="text-xs text-muted-foreground">Chart embed is unavailable right now. Check your connection and try again.</span></>}
    </div>}
  </div>;
}

function ChartCard({ number }: { number: number }) {
  const [indicators,setIndicators]=useState(["MAExp@tv-basicstudies"]);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setFullscreen(false); };
    window.addEventListener("keydown", close);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", close); };
  }, [fullscreen]);
  const [symbol, setSymbol] = useState<string>(symbols[(number - 1) % symbols.length][0]);
  const [query, setQuery] = useState<string>(symbols[(number - 1) % symbols.length][0]);
  const [interval, setInterval] = useState("60");
  const applySymbol = (event: FormEvent) => { event.preventDefault(); const clean = query.trim().toUpperCase(); if (!clean) return; const normalized = clean.includes(":") ? clean : `NSE:${clean.replace(/\s+/g, "")}`; setSymbol(normalized); setQuery(normalized); };
  const card = <section role={fullscreen ? "dialog" : undefined} aria-modal={fullscreen || undefined} aria-label={fullscreen ? `Chart ${number} full screen` : undefined}
    className={fullscreen ? "fixed inset-0 z-[110] flex flex-col overflow-auto bg-card p-3 sm:p-5" : "min-w-0 overflow-hidden rounded-lg border border-border bg-card"}>
    <div className="flex flex-wrap items-center justify-end gap-2 border-b border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <details className="relative"><summary className="cursor-pointer rounded-md border border-border px-2 py-1.5 text-xs">Indicators</summary><div className="absolute left-0 top-full z-40 mt-1 w-44 space-y-3 rounded-lg border border-border bg-card p-3 shadow-xl">{[["MAExp@tv-basicstudies","EMA 44"],["RSI@tv-basicstudies","RSI"],["StochasticRSI@tv-basicstudies","Stochastic RSI"]].map(([id,label])=><label key={id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={indicators.includes(id)} onChange={e=>setIndicators(old=>e.target.checked?[...old,id]:old.filter(x=>x!==id))}/>{label}</label>)}</div></details>
        <button type="button" onClick={()=>setFullscreen(value=>!value)} aria-label={fullscreen ? `Exit Full Screen ${number}` : `Full Screen ${number}`} title={fullscreen ? "Exit Full Screen" : "Full Screen"} className="rounded-md border border-border bg-background p-2 hover:bg-surface-alt">
          {fullscreen ? <Minimize2 className="size-4"/> : <Maximize2 className="size-4"/>}
        </button>
        <form data-demo-interactive onSubmit={applySymbol} className="flex min-w-0 items-center gap-1"><label><span className="sr-only">Search symbol for chart {number}</span><input list={`chart-symbols-${number}`} aria-label={`Search symbol for chart ${number}`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search NSE stocks or symbol" className="w-36 rounded-md border border-input bg-background px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-primary sm:w-48"/><datalist id={`chart-symbols-${number}`}>{symbols.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</datalist></label><button aria-label={`Apply symbol to chart ${number}`} className="rounded-md border border-border bg-background p-1.5 hover:bg-surface-alt"><Search className="size-3.5"/></button></form>
        <label className="relative"><span className="sr-only">Chart {number} timeframe</span><select aria-label={"Chart " + number + " timeframe"} value={interval} onChange={(e) => setInterval(e.target.value)} className="max-w-28 appearance-none rounded-md border border-input bg-background py-1.5 pl-2 pr-2 text-xs outline-none focus:ring-1 focus:ring-primary">{intervals.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
      </div>
    </div>
    <div className={fullscreen ? "min-h-0 flex-1" : undefined}>
      <TradingViewEmbed symbol={symbol} interval={interval} indicators={indicators}/>
    </div>
  </section>;
  return fullscreen ? <><div className="min-h-[300px]" aria-hidden="true"/>{createPortal(card, document.body)}</> : card;
}

export function TradingViewCharts() {
  const { plan, isAdmin } = useAccess();
  const displayPlan: Plan = isAdmin ? "Elite" : plan;
  const planInfo = plans.find((x) => x.name === displayPlan)!;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-start gap-3">
      <span className={cn("inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium", displayPlan === "Elite" ? "border-warning text-warning" : "border-border text-foreground")}>
        {displayPlan} · {planInfo.charts} {planInfo.charts === 1 ? "chart" : "charts"}
      </span>
      <span className="text-xs text-muted-foreground">Pro Plan: 2 Charts <span className="mx-1">|</span> Elite Plan: 6 Charts</span>
    </div>
    <div className={cn("grid min-w-0 gap-3", displayPlan === "Free" ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-2", displayPlan === "Elite" && "2xl:grid-cols-3")}>
      {Array.from({ length: planInfo.charts }, (_, i) => <ChartCard key={i + 1} number={i + 1} />)}
    </div>
    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground"><CircleHelp className="mt-0.5 size-3.5 shrink-0" />All charts use the TradingView widget, including crypto. Widgets include their own attribution and may include external links.</p>
  </div>;
}
