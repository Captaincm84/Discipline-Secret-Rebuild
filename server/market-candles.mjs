import { symbols, intervals, parseClosedKlines } from '../tools/collector/binance-feed.mjs';

export async function sharedCandles(symbol, interval, fetcher=fetch) {
  if (typeof symbol!=='string' || typeof interval!=='string' || !symbols.includes(symbol) || !intervals.includes(interval)) throw Error('Unsupported symbol or interval.');
  const url=new URL('https://data-api.binance.vision/api/v3/klines');
  url.searchParams.set('symbol',symbol); url.searchParams.set('interval',interval); url.searchParams.set('limit','100');
  const response=await fetcher(url,{signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error(`Market feed returned HTTP ${response.status}.`);
  const raw=await response.json(), now=Date.now();
  parseClosedKlines(raw,now);
  return {symbol,interval,fetchedAt:new Date(now).toISOString(),candles:raw.filter(row=>Number(row[6])<now)};
}
