import { useEffect, useState } from "react";
import { candleFreshness } from "@/lib/data-freshness";
import { candleQuality } from "@/lib/candle-quality";
import type { Candle } from "@/lib/market-scanner";

export function DataFreshness({ candles, crypto, auto, onAuto, refreshError }: { candles: Candle[]; crypto: boolean; auto: boolean; onAuto: (v:boolean)=>void; refreshError: string }) {
  const [now,setNow] = useState(Date.now);
  useEffect(()=>{ const timer=window.setInterval(()=>setNow(Date.now()),30000); return ()=>window.clearInterval(timer); },[]);
  const freshness = candleFreshness(candles,now);
  const quality = candleQuality(candles);
  return <section className="rounded-xl border border-border bg-card p-4 space-y-2">
    <h2 className="font-semibold">Market Data Freshness</h2>
    <p className="text-sm">{freshness.status} · Last candle {candles.at(-1) ? new Date(candles.at(-1)!.time).toLocaleString() : "Unavailable"}</p>
    <p className="text-xs text-muted-foreground">Estimated interval {Math.round(freshness.intervalMs/60000)} min. Stale means the estimated close is over two intervals old.</p>
    <div className="border-t border-border pt-2 space-y-1"><h3 className="font-medium text-sm">Candle Data Quality</h3>
      <p className="text-sm">{quality.count} candles · {quality.invalid} invalid · {quality.duplicates} duplicates · {quality.outOfOrder} out of order · {quality.largeGaps} large gaps</p>
      <p className="text-xs text-muted-foreground">Gaps are intervals over 1.5× the median. Market closures can also create gaps.</p></div>
    {crypto && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={e=>onAuto(e.target.checked)}/> Refresh Binance every 60 seconds while this page is open</label>}
    {refreshError && <p role="alert" className="text-sm text-loss">{refreshError}</p>}
  </section>;
}
