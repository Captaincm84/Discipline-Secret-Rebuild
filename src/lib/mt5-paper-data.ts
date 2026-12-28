import type { Candle } from "./candle";
import type { MarketInterval } from "./crypto-market-data";

export type MarketSnapshot = { broker_symbol?: string; quote?: {bid:number;ask:number;time:number}|null; candles?: Record<string,number[][]> };
export function parsePaperMarket(snapshot: MarketSnapshot | null | undefined, interval: MarketInterval, now=Date.now()) {
  const quote=snapshot?.quote;
  const validQuote=quote && [quote.bid,quote.ask,quote.time].every(Number.isFinite) && quote.bid>0 && quote.ask>=quote.bid &&
    quote.time*1000<=now+5000 && now-quote.time*1000<=120000;
  const candles:Candle[]=(snapshot?.candles?.[interval]||[]).flatMap(row=>{
    if (!Array.isArray(row) || row.length<6 || !row.slice(0,6).every(Number.isFinite)) return [];
    const [time,open,high,low,close,volume]=row;
    if (time<=0 || time*1000>now || low<=0 || high<Math.max(open,close) || low>Math.min(open,close) || volume<0) return [];
    return [{time:new Date(time*1000).toISOString(),open,high,low,close,volume}];
  }).sort((a,b)=>Date.parse(a.time)-Date.parse(b.time));
  return {candles,price:validQuote?(quote.bid+quote.ask)/2:null,quoteTime:quote?.time||null,brokerSymbol:snapshot?.broker_symbol};
}
