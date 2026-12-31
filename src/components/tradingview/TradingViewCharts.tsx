import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Activity, CandlestickChart, CircleHelp, ChevronDown, Maximize2, Minimize2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAccess } from "@/components/access/AccessContext";

type Plan = "Free" | "Pro" | "Elite";
type ChartSettings = { symbol: string; interval: string; indicators: string[]; style:string };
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

function TradingViewEmbed({ symbol, interval, indicators, style }: ChartSettings) {
  const containerRef = useRef<HTMLDivElement>(null);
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
      style,
      locale: "en",
      allow_symbol_change: false,
      calendar: false,
      gridColor: "rgba(0, 0, 0, 0)",
      studies: indicators.map(id=>id==="MAExp@tv-basicstudies"?{id,inputs:{length:44}}:{id}),
      studies_overrides: JSON.stringify({"moving average exponential.length":44}),
      hide_side_toolbar: true,
      hide_top_toolbar: true,
      hide_legend: true,
      hide_volume: true,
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
  }, [symbol, interval, indicators.join(","),style]);

  return <div className="relative h-[300px] w-full overflow-hidden bg-[#0f172a] sm:h-[340px] xl:h-[370px]">
    <div ref={containerRef} className="tradingview-widget-container h-full w-full" />
    {status !== "ready" && <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0f172a] px-5 text-center">
      {status === "loading" ? <><Activity className="size-6 animate-pulse text-primary" /><span className="text-sm font-medium">Loading TradingView chart…</span></> : <><CandlestickChart className="size-7 text-muted-foreground" /><span className="text-sm font-medium">{symbol}</span><span className="text-xs text-muted-foreground">Chart embed is unavailable right now. Check your connection and try again.</span></>}
    </div>}
  </div>;
}

const indicatorOptions=[["MAExp@tv-basicstudies","EMA 44"],["RSI@tv-basicstudies","RSI"],["StochasticRSI@tv-basicstudies","Stochastic RSI"]] as const;
function ChartCard({ number }: { number: number }) {
 const [indicators,setIndicators]=useState<string[]>(["MAExp@tv-basicstudies"]),[indicatorOpen,setIndicatorOpen]=useState(false),[indicatorQuery,setIndicatorQuery]=useState("");
 const [fullscreen,setFullscreen]=useState(false),[searchOpen,setSearchOpen]=useState(false),[style,setStyle]=useState("1");
 const indicatorRef=useRef<HTMLDivElement>(null),searchRef=useRef<HTMLFormElement>(null);
 const [symbol,setSymbol]=useState<string>(symbols[(number-1)%symbols.length][0]),[query,setQuery]=useState<string>(symbols[(number-1)%symbols.length][0]),[interval,setInterval]=useState("60");
 useEffect(()=>{
  const outside=(event:PointerEvent)=>{if(!indicatorRef.current?.contains(event.target as Node))setIndicatorOpen(false);if(!searchRef.current?.contains(event.target as Node))setSearchOpen(false);};
  const close=()=>{setIndicatorOpen(false);setSearchOpen(false);};
  const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")close();};
  document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);window.addEventListener("blur",close);
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);window.removeEventListener("blur",close);};
 },[]);
 useEffect(()=>{if(!fullscreen)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")setFullscreen(false);};window.addEventListener("keydown",escape);return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",escape);};},[fullscreen]);
 const chooseSymbol=(value:string)=>{const clean=value.trim().toUpperCase();if(!clean)return;const next=clean.includes(":")?clean:`NSE:${clean.replace(/\s+/g,"")}`;setSymbol(next);setQuery(next);setSearchOpen(false);};
 const applySymbol=(event:FormEvent)=>{event.preventDefault();chooseSymbol(query);};
 const matches=symbols.filter(([value,name])=>(value+" "+name).toLowerCase().includes(query.toLowerCase()));
 const card=<section role={fullscreen?"dialog":undefined} aria-modal={fullscreen||undefined} aria-label={fullscreen?`Chart ${number} full screen`:undefined} className={fullscreen?"fixed inset-0 z-[110] flex flex-col overflow-auto bg-card p-3 sm:p-5":"min-w-0 overflow-hidden rounded-lg border border-border bg-card"}>
  <div data-demo-interactive className="flex flex-wrap items-center justify-end gap-2 border-b border-border p-2">
   <div className="flex flex-wrap items-center gap-2">
    <div ref={indicatorRef} className="relative"><button type="button" aria-expanded={indicatorOpen} aria-controls={`chart-indicators-${number}`} onClick={()=>{setIndicatorOpen(v=>!v);setSearchOpen(false);}} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs">Indicators<ChevronDown className="size-3"/></button>
     {indicatorOpen&&<section id={`chart-indicators-${number}`} role="dialog" aria-label={`Indicators for chart ${number}`} className="absolute left-0 top-full z-40 mt-1 w-56 space-y-3 rounded-lg border border-border bg-card p-3 shadow-xl"><div className="flex items-center justify-between"><h3 className="text-xs font-semibold">Indicators</h3><button type="button" aria-label={`Close indicators for chart ${number}`} onClick={()=>setIndicatorOpen(false)} className="rounded p-1 hover:bg-surface-alt"><X className="size-4"/></button></div><input aria-label={`Search indicators for chart ${number}`} placeholder="Search indicators" value={indicatorQuery} onChange={e=>setIndicatorQuery(e.target.value)} className="w-full rounded-md border border-border bg-background px-2 py-2 text-xs"/>{indicatorOptions.filter(([,label])=>label.toLowerCase().includes(indicatorQuery.toLowerCase())).map(([id,label])=><label key={id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={indicators.includes(id)} onChange={e=>setIndicators(old=>e.target.checked?[...old,id]:old.filter(x=>x!==id))}/>{label}</label>)}</section>}
    </div>
    <button type="button" onClick={()=>setFullscreen(v=>!v)} aria-label={fullscreen?`Exit Full Screen ${number}`:`Full Screen ${number}`} title={fullscreen?"Exit Full Screen":"Full Screen"} className="rounded-md border border-border bg-background p-2 hover:bg-surface-alt">{fullscreen?<Minimize2 className="size-4"/>:<Maximize2 className="size-4"/>}</button>
    <form ref={searchRef} onSubmit={applySymbol} className="relative flex min-w-0 items-center gap-1"><label><span className="sr-only">Search symbol for chart {number}</span><input aria-label={`Search symbol for chart ${number}`} aria-expanded={searchOpen} aria-controls={`chart-symbols-${number}`} value={query} onFocus={()=>{setSearchOpen(true);setIndicatorOpen(false);}} onChange={e=>{setQuery(e.target.value);setSearchOpen(true);}} placeholder="Search stocks or symbol" className="w-36 rounded-md border border-input bg-background px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-primary sm:w-48"/></label><button aria-label={`Apply symbol to chart ${number}`} className="rounded-md border border-border bg-background p-1.5 hover:bg-surface-alt"><Search className="size-3.5"/></button>
     {searchOpen&&<section id={`chart-symbols-${number}`} role="dialog" aria-label={`Symbol search for chart ${number}`} className="absolute right-0 top-full z-40 mt-1 w-72 max-w-[calc(100vw-3rem)] rounded-lg border border-border bg-card p-2 shadow-xl"><div className="mb-1 flex items-center justify-between px-1"><h3 className="text-xs font-semibold">Stock search</h3><button type="button" aria-label={`Close symbol search for chart ${number}`} onClick={()=>setSearchOpen(false)} className="rounded p-1 hover:bg-surface-alt"><X className="size-4"/></button></div><div className="max-h-48 overflow-y-auto">{matches.map(([value,name])=><button key={value} type="button" onClick={()=>chooseSymbol(value)} className="block w-full rounded px-2 py-2 text-left text-xs hover:bg-surface-alt"><b>{value}</b><span className="ml-2 text-muted-foreground">{name}</span></button>)}{!matches.length&&<p className="p-2 text-xs text-muted-foreground">Press Enter to use this exact symbol.</p>}</div></section>}
    </form>
    <label><span className="sr-only">Chart {number} timeframe</span><select aria-label={`Chart ${number} timeframe`} value={interval} onChange={e=>setInterval(e.target.value)} className="max-w-28 rounded-md border border-input bg-background px-2 py-1.5 text-xs">{intervals.map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>
    <label><span className="sr-only">Chart {number} style</span><select aria-label={`Chart ${number} style`} value={style} onChange={e=>setStyle(e.target.value)} className="max-w-24 rounded-md border border-input bg-background px-2 py-1.5 text-xs">{[["1","Candles"],["0","Bars"],["2","Line"],["3","Area"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   </div>
  </div>
  <div className={fullscreen?"min-h-0 flex-1":undefined}><TradingViewEmbed symbol={symbol} interval={interval} indicators={indicators} style={style}/></div>
 </section>;
 return fullscreen?<><div className="min-h-[300px]" aria-hidden="true"/>{createPortal(card,document.body)}</>:card;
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
