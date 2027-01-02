import { useEffect, useRef, useState } from "react";

const widgets = [
  { title: "Market Overview", script: "market-overview", height: 420, config: { tabs: [
    { title: "Forex", symbols: [{ s: "FX:EURUSD" }, { s: "FX:GBPUSD" }, { s: "OANDA:XAUUSD" }, { s: "FX:USDJPY" }] },
    { title: "Indices", symbols: [{ s: "FOREXCOM:SPXUSD" }, { s: "NASDAQ:NDX" }, { s: "NSE:NIFTY" }] }
  ] } },
  { title: "Market Data", script: "market-quotes", height: 400, config: { symbolsGroups: [{ name: "Forex & metals", symbols: [{ name: "FX:EURUSD" }, { name: "FX:GBPUSD" }, { name: "OANDA:XAUUSD" }, { name: "FX:USDJPY" }] }] } },
  { title: "Screener", script: "screener", height: 450, config: { market: "forex", showToolbar: true, defaultColumn: "overview" } },
  { title: "Technical Analysis", script: "technical-analysis", height: 420, config: { symbol: "OANDA:XAUUSD", interval: "1h", width: "100%", isTransparent: false } },
  { title: "Top Stories", script: "timeline", height: 420, config: { feedMode: "all_symbols", displayMode: "regular" } },
  { title: "Economic Calendar", script: "events", height: 450, config: { importanceFilter: "-1,0,1" } },
];
const analysisSymbols = [
  ["OANDA:XAUUSD", "Gold · XAU/USD"], ["FX:EURUSD", "EUR/USD"], ["FX:GBPUSD", "GBP/USD"], ["FX:USDJPY", "USD/JPY"],
  ["NSE:NIFTY", "Nifty 50"], ["NSE:BANKNIFTY", "Bank Nifty"], ["NSE:RELIANCE", "Reliance"], ["NSE:INFY", "Infosys"],
  ["NSE:TCS", "TCS"], ["NSE:HDFCBANK", "HDFC Bank"], ["NASDAQ:AAPL", "Apple"], ["NASDAQ:NVDA", "NVIDIA"],
] as const;
function Widget({ widget, symbol }: { widget: typeof widgets[number]; symbol?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if(widget.script!=="events")return;
    const fit=()=>{
      const frame=viewportRef.current;
      if(!frame)return;
      const visibleHeight=window.visualViewport?.height||window.innerHeight;
      const top=Math.max(0,frame.getBoundingClientRect().top);
      frame.style.height=`${Math.max(200,visibleHeight-top-16)}px`;
    };
    fit();
    const observer=new ResizeObserver(fit);
    if(viewportRef.current?.parentElement)observer.observe(viewportRef.current.parentElement);
    window.addEventListener("resize",fit);
    window.visualViewport?.addEventListener("resize",fit);
    return()=>{observer.disconnect();window.removeEventListener("resize",fit);window.visualViewport?.removeEventListener("resize",fit);};
  },[widget.script]);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const content = document.createElement("div");
    content.className = "tradingview-widget-container__widget";
    content.style.cssText = "position:relative;width:100%;height:calc(100% - 24px);min-width:0;min-height:0;overflow:hidden";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-" + widget.script + ".js";
    script.async = true;
    script.textContent = JSON.stringify({ autosize: true, width: "100%", height: "100%", theme: "dark", colorTheme: "dark", isTransparent: false, locale: "en", ...widget.config, ...(symbol ? { symbol } : {}) });
    const credit = document.createElement("a");
    credit.href = "https://www.tradingview.com/";
    credit.target = "_blank";
    credit.rel = "noreferrer";
    credit.textContent = "TradingView";
    credit.className = "shrink-0 px-2 py-1 text-xs text-muted-foreground";
    root.replaceChildren(content, credit, script);
    return () => root.replaceChildren();
  }, [widget, symbol]);
  return <div ref={viewportRef} className="market-widget-viewport min-w-0 bg-[#0b0e11]" aria-label={widget.title}><div ref={ref} className="tradingview-widget-container market-widget-frame" /></div>;
}
export function NewsMarketWidget({ kind }: { kind: "stories" | "calendar" }) {
  const widget = kind === "stories" ? widgets[4] : widgets[5];
  return <Widget key={widget.script} widget={widget} />;
}
export function MarketOverview() {
  const [selected, setSelected] = useState(0);
  const [symbol, setSymbol] = useState<string>("OANDA:XAUUSD");
  const [query, setQuery] = useState("");
  return <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-[#0b0e11]">
    <div role="tablist" aria-label="Market widgets" className="segmented-control flex overflow-x-auto border-b border-border bg-[#131722] px-2">
      {widgets.map((widget, index) => <button key={widget.script} id={`market-tab-${index}`} role="tab" aria-selected={selected === index} aria-controls="market-widget" onClick={() => setSelected(index)} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium ${selected === index ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{widget.title}</button>)}
    </div>
    <div id="market-widget" role="tabpanel" aria-labelledby={`market-tab-${selected}`}>
      {widgets[selected].script === "technical-analysis" && <div className="flex flex-wrap items-center gap-3 border-b border-border bg-[#131722] px-3 py-2">
        <label className="flex items-center gap-2 text-sm text-foreground">Symbol
          <select value={symbol} onChange={event => setSymbol(event.target.value)} className="rounded-md border border-border bg-[#0b0e11] px-2 py-1.5 text-sm">
            {!analysisSymbols.some(([value]) => value === symbol) && <option value={symbol}>{symbol}</option>}
            {analysisSymbols.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <form className="flex gap-2" onSubmit={event => { event.preventDefault(); const next = query.trim().toUpperCase(); if (next) { setSymbol(next.includes(":") ? next : `NSE:${next}`); setQuery(""); } }}>
          <input aria-label="TradingView symbol" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. NSE:SBIN" className="w-36 rounded-md border border-border bg-[#0b0e11] px-2 py-1.5 text-sm" />
          <button className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground">Apply</button>
        </form>
      </div>}
      <Widget key={widgets[selected].script} widget={widgets[selected]} symbol={widgets[selected].script === "technical-analysis" ? symbol : undefined} />
    </div>
  </section>;
}
