import { useEffect, useRef, useState } from "react";

const symbols = [
  "NASDAQ:AAPL", "NASDAQ:NVDA", "NASDAQ:MSFT", "NASDAQ:TSLA", "NASDAQ:AMZN",
  "NASDAQ:GOOGL", "NASDAQ:META", "NASDAQ:AMD", "NYSE:JPM", "NYSE:V",
];

export function MarketTicker() {
  const container = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    setStatus("loading");
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js";
    script.async = true;
    script.textContent = JSON.stringify({
      symbols: symbols.map(proName => ({ proName, description: "" })),
      showSymbolLogo: true,
      colorTheme: "dark",
      isTransparent: false,
      displayMode: "regular",
      locale: "en",
    });
    const observer = new MutationObserver(() => {
      if (host.querySelector("iframe")) { setStatus("ready"); window.clearTimeout(timeout); }
    });
    const timeout = window.setTimeout(() => setStatus("unavailable"), 20000);
    script.onerror = () => { window.clearTimeout(timeout); setStatus("unavailable"); };
    observer.observe(host, { childList: true, subtree: true });
    host.append(widget, script);
    return () => {
      observer.disconnect();
      window.clearTimeout(timeout);
      script.onerror = null;
      host.replaceChildren();
    };
  }, [attempt]);

  useEffect(() => {
    const view = viewport.current;
    if (!view || status !== "ready") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, last = 0, position = view.scrollLeft, direction = 1;
    const tick = (time: number) => {
      const delta = last ? Math.min(50, time - last) : 0;
      last = time;
      const max = view.scrollWidth - view.clientWidth;
      if (paused.current || reduced.matches) position = view.scrollLeft;
      else if (max > 0) {
        position += direction * delta * .025;
        if (position >= max) { position = max; direction = -1; }
        if (position <= 0) { position = 0; direction = 1; }
        view.scrollLeft = position;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [status]);

  return <section aria-label="Market prices" className="min-w-0 border-b border-border bg-[#131317]">
    <div ref={viewport} tabIndex={0} aria-label="Scrollable stock prices"
      onPointerEnter={event=>{if(event.pointerType==="mouse")paused.current=true;}}
      onPointerLeave={event=>{if(event.pointerType==="mouse")paused.current=false;}}
      onPointerDown={()=>{paused.current=true;}} onPointerUp={()=>{paused.current=false;}} onPointerCancel={()=>{paused.current=false;}}
      onFocus={()=>{paused.current=true;}} onBlur={()=>{paused.current=false;}}
      className="w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div ref={container} className="tradingview-widget-container min-h-10 min-w-[2200px] overflow-hidden"/>
    </div>
    {status !== "ready" && <p role="status" className="px-4 py-2 text-center text-xs text-muted-foreground">
      {status === "loading" ? "Loading market prices…" : <>TradingView market prices are currently unavailable. <button onClick={()=>setAttempt(n=>n+1)} className="text-info underline">Retry</button></>}
    </p>}
    <div className="px-3 pb-1 text-right text-[10px] text-muted-foreground">
      <a href="https://www.tradingview.com/markets/" target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">Market data by TradingView</a>
    </div>
  </section>;
}
