import { symbols, intervals, parseClosedKlines } from '../tools/collector/binance-feed.mjs';

const intervalMilliseconds={ '5m':300000, '15m':900000, '1h':3600000, '4h':14400000, '1d':86400000 };

export async function storedCandles(symbol, interval, fetcher=fetch, env=process.env, now=Date.now()) {
  const base=env.VITE_SUPABASE_URL, key=env.VITE_SUPABASE_ANON_KEY;
  if (!base || !key || !intervals.includes(interval) || !symbols.includes(symbol)) return null;
  const duration=intervalMilliseconds[interval];
  try {
    const url=new URL('/rest/v1/smm_market_candles',base);
    url.search=new URLSearchParams({select:'open_time,open,high,low,close,volume',symbol:`eq.${symbol}`,interval_name:`eq.${interval}`,order:'open_time.desc',limit:'100'}).toString();
    const response=await fetcher(url,{headers:{apikey:key},signal:AbortSignal.timeout(4000)});
    if (!response.ok) return null;
    const rows=await response.json();
    if (!Array.isArray(rows) || !rows.length) return null;
    const candles=rows.map(r=>[Number(r.open_time),r.open,r.high,r.low,r.close,r.volume,Number(r.open_time)+duration-1]).reverse();
    const latest=Number(candles.at(-1)[6]);
    if (latest>=now || now-latest>duration*2) return null;
    if (parseClosedKlines(candles,now).length!==candles.length) return null;
    return {symbol,interval,fetchedAt:new Date(now).toISOString(),source:'database',candles};
  } catch { return null; }
}

export async function sharedCandles(symbol, interval, fetcher=fetch) {
  if (typeof symbol!=='string' || typeof interval!=='string' || !symbols.includes(symbol) || !intervals.includes(interval)) throw Error('Unsupported symbol or interval.');
  const stored=await storedCandles(symbol,interval,fetcher);
  if (stored) return stored;
  const url=new URL('https://data-api.binance.vision/api/v3/klines');
  url.searchParams.set('symbol',symbol); url.searchParams.set('interval',interval); url.searchParams.set('limit','100');
  const response=await fetcher(url,{signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error(`Market feed returned HTTP ${response.status}.`);
  const raw=await response.json(), now=Date.now();
  parseClosedKlines(raw,now);
  return {symbol,interval,fetchedAt:new Date(now).toISOString(),source:'binance',candles:raw.filter(row=>Number(row[6])<now)};
}
