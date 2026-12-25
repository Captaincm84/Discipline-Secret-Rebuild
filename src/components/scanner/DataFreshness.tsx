import { useEffect, useState } from "react";
import { candleFreshness } from "@/lib/data-freshness";
import type { Candle } from "@/lib/market-scanner";

export function DataFreshness({ candles, crypto, auto, onAuto, refreshError }: { candles: Candle[]; crypto: boolean; auto: boolean; onAuto: (v:boolean)=>void; refreshError: string }) {
  const [now,setNow] = useState(Date.now);
  useEffect(()=>{ const timer=window.setInterval(()=>setNow(Date.now()),30000); return ()=>window.clearInterval(timer); },[]);
  const freshness = candleFreshness(candles,now);
  return <section className="rounded-xl border border-border bg-card p-4 space-y-2">
    <h2 className="font-semibold">Market Data Freshness</h2>
    <p className="text-sm">{freshness.status} · Last candle {candles.at(-1) ? new Date(candles.at(-1)!.time).toLocaleString() : "Unavailable"}</p>
    <p className="text-xs text-muted-foreground">Estimated interval {Math.round(freshness.intervalMs/60000)} min. Stale means the estimated close is over two intervals old.</p>
    {crypto && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={e=>onAuto(e.target.checked)}/> Refresh Binance every 60 seconds while this page is open</label>}
    {refreshError && <p role="alert" className="text-sm text-loss">{refreshError}</p>}
  </section>;
}
