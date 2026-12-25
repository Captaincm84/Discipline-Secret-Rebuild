import type { Candle } from "./market-scanner.ts";

export function candleFreshness(candles: Candle[], now = Date.now()) {
  const times = candles.slice(-21).map(c=>Date.parse(c.time));
  const gaps = times.slice(1).map((t,i)=>t-times[i]).filter(n=>n>0 && Number.isFinite(n)).sort((a,b)=>a-b);
  if (!gaps.length || !Number.isFinite(now)) return { status:"Unknown" as const, intervalMs:0, ageMs:0 };
  const intervalMs = gaps[Math.floor(gaps.length/2)], lastClose = times[times.length-1]+intervalMs;
  const ageMs = now-lastClose;
  const status = !Number.isFinite(ageMs) || ageMs < -intervalMs ? "Unknown" : ageMs > intervalMs*2 ? "Stale" : "Fresh";
  return {status,intervalMs,ageMs:Math.max(0,ageMs)};
}
