import { useEffect, useRef } from "react";

const widgets = [
  { title: "Market Overview", script: "market-overview", height: 420, config: { tabs: [
    { title: "Forex", symbols: [{ s: "FX:EURUSD" }, { s: "FX:GBPUSD" }, { s: "OANDA:XAUUSD" }, { s: "FX:USDJPY" }] },
    { title: "Indices", symbols: [{ s: "FOREXCOM:SPXUSD" }, { s: "NASDAQ:NDX" }, { s: "NSE:NIFTY" }] }
  ] } },
  { title: "Market Data", script: "market-quotes", height: 400, config: { symbolsGroups: [{ name: "Forex & metals", symbols: [{ name: "FX:EURUSD" }, { name: "FX:GBPUSD" }, { name: "OANDA:XAUUSD" }, { name: "FX:USDJPY" }] }] } },
  { title: "Screener", script: "screener", height: 450, config: { market: "forex", showToolbar: true, defaultColumn: "overview" } },
  { title: "Technical Analysis", script: "technical-analysis", height: 420, config: { symbol: "OANDA:XAUUSD", interval: "1h", width: "100%", isTransparent: true } },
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
    content.style.height = "calc(100% - 24px)";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-" + widget.script + ".js";
    script.async = true;
    script.textContent = JSON.stringify({ autosize: true, width: "100%", height: "100%", theme: "dark", locale: "en", ...widget.config });
    const credit = document.createElement("a");
    credit.href = "https://www.tradingview.com/";
    credit.target = "_blank";
    credit.rel = "noreferrer";
    credit.textContent = "TradingView";
    credit.className = "text-xs text-muted-foreground";
    root.replaceChildren(content, credit, script);
    return () => root.replaceChildren();
  }, [widget]);
  return <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card"><h2 className="border-b border-border px-4 py-3 text-sm font-semibold">{widget.title}</h2><div ref={ref} className="tradingview-widget-container w-full px-2 py-2" style={{height:widget.height}} /></section>;
}
export function MarketOverview() {
  return <div className="grid min-w-0 gap-3 lg:grid-cols-2">{widgets.map(widget => <div key={widget.script} className={widget.script === "market-overview" || widget.script === "screener" ? "min-w-0 lg:col-span-2" : "min-w-0"}><Widget widget={widget} /></div>)}</div>;
}
