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
function Widget({ widget }: { widget: typeof widgets[number] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const content = document.createElement("div");
    content.className = "tradingview-widget-container__widget";
    content.style.cssText = "position:relative;width:100%;flex:1 1 0;min-height:0;overflow:hidden";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-" + widget.script + ".js";
    script.async = true;
    script.textContent = JSON.stringify({ autosize: true, width: "100%", height: "100%", theme: "dark", colorTheme: "dark", isTransparent: false, locale: "en", ...widget.config });
    const credit = document.createElement("a");
    credit.href = "https://www.tradingview.com/";
    credit.target = "_blank";
    credit.rel = "noreferrer";
    credit.textContent = "TradingView";
    credit.className = "shrink-0 px-2 py-1 text-xs text-muted-foreground";
    root.replaceChildren(content, credit, script);
    return () => root.replaceChildren();
  }, [widget]);
  return <div ref={ref} className="tradingview-widget-container market-widget-frame flex min-h-0 w-full flex-col bg-[#0b0e11]" style={{height: "max(520px, calc(100dvh - 150px))"}} />;
}
export function MarketOverview() {
  const [selected, setSelected] = useState(0);
  return <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-[#0b0e11]">
    <div role="tablist" aria-label="Market widgets" className="flex overflow-x-auto border-b border-border bg-[#131722] px-2">
      {widgets.map((widget, index) => <button key={widget.script} id={`market-tab-${index}`} role="tab" aria-selected={selected === index} aria-controls="market-widget" onClick={() => setSelected(index)} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium ${selected === index ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{widget.title}</button>)}
    </div>
    <div id="market-widget" role="tabpanel" aria-labelledby={`market-tab-${selected}`}><Widget key={widgets[selected].script} widget={widgets[selected]} /></div>
  </section>;
}
