import type { Candle } from "./market-scanner.ts";

export function candleQuality(candles: Candle[]) {
  const times=candles.map(c=>Date.parse(c.time));
  const invalid=candles.filter((c,i)=>!Number.isFinite(times[i]) || ![c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite) || c.low<=0 || c.high<Math.max(c.open,c.close) || c.low>Math.min(c.open,c.close) || c.volume<0).length;
  const gaps=times.slice(1).map((t,i)=>t-times[i]);
  const duplicates=gaps.filter(g=>g===0).length, outOfOrder=gaps.filter(g=>g<0).length;
  const positive=gaps.filter(g=>g>0 && Number.isFinite(g)).sort((a,b)=>a-b);
  const interval=positive.length ? positive[Math.floor(positive.length/2)] : 0;
  const largeGaps=interval ? gaps.filter(g=>g>interval*1.5).length : 0;
  return {count:candles.length,invalid,duplicates,outOfOrder,largeGaps,interval};
}
