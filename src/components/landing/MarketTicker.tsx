import { useEffect, useRef, useState } from "react";

const symbols = [
  "NASDAQ:AAPL", "NASDAQ:NVDA", "NASDAQ:MSFT", "NASDAQ:TSLA", "NASDAQ:AMZN",
  "NASDAQ:GOOGL", "NASDAQ:META", "NASDAQ:AMD", "NYSE:JPM", "NYSE:V",
];

export function MarketTicker() {
  const container = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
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
      largeChartUrl: "",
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
    const host = track.current;
    if (!host || status !== "ready") return;
    let frame = 0;
    let last = 0;
    let position = 0;
    let direction = 1;
    const tick = (time: number) => {
      const elapsed = last ? Math.min(time - last, 100) : 0;
      last = time;
      const distance = Math.max(0, host.offsetWidth - (host.parentElement?.clientWidth ?? 0));
      position += elapsed * 0.05 * direction;
      if (position >= distance) { position = distance; direction = -1; }
      if (position <= 0) { position = 0; direction = 1; }
      host.style.transform = `translate3d(${-position}px, 0, 0)`;
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      host.style.transform = "";
    };
  }, [status]);

  return <section aria-label="Market prices" className="min-w-0 border-b border-border bg-[#131317]">
    <div className="w-full overflow-hidden">
      <div ref={track} style={{ width: "max(3000px, 150vw)", willChange: "transform" }}>
        <div ref={container} className="tradingview-widget-container min-h-12 w-full overflow-hidden"/>
      </div>
    </div>
    {status !== "ready" && <p role="status" className="px-4 py-2 text-center text-xs text-muted-foreground">
      {status === "loading" ? "Loading market prices…" : <>TradingView market prices are currently unavailable. <button onClick={()=>setAttempt(n=>n+1)} className="text-info underline">Retry</button></>}
    </p>}
    <div className="px-3 pb-1 text-right text-[10px] text-muted-foreground">
      <a href="https://www.tradingview.com/markets/" target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">Market data by TradingView</a>
    </div>
  </section>;
}
