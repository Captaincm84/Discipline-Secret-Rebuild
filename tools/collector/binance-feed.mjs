export const symbols = ['BTCUSDT','ETHUSDT','SOLUSDT'];
export const intervals = ['5m','15m','1h','4h','1d'];

export function parseClosedKlines(payload, now=Date.now()) {
  if (!Array.isArray(payload)) throw Error('Unexpected Binance response.');
  const result=[];
  for (const row of payload) {
    if (!Array.isArray(row) || !Number.isFinite(Number(row[6]))) throw Error('Invalid candle response.');
    if (Number(row[6])>=now) continue;
    const [time,open,high,low,close,volume]=row.slice(0,6).map(Number);
    if (![time,open,high,low,close,volume].every(Number.isFinite) || time<=0 || low<=0 || high<Math.max(open,close) || low>Math.min(open,close) || volume<0) throw Error('Invalid candle values.');
    result.push({time,open,high,low,close,volume});
  }
  return result;
}
export async function fetchClosedKlines(symbol,interval,fetcher=fetch) {
  if (!symbols.includes(symbol) || !intervals.includes(interval)) throw Error('Unsupported symbol or interval.');
  const url=new URL('https://data-api.binance.vision/api/v3/klines');
  url.searchParams.set('symbol',symbol); url.searchParams.set('interval',interval); url.searchParams.set('limit','1000');
  const response=await fetcher(url,{signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error(`Binance returned HTTP ${response.status}.`);
  return parseClosedKlines(await response.json());
}
export async function collectOnce(store, selected, interval, fetcher=fetch) {
  const results=[];
  for (const symbol of selected) {
    try {
      const rows=await fetchClosedKlines(symbol,interval,fetcher);
      store.write(symbol,interval,rows); store.log(symbol,interval,rows.length);
      results.push({symbol,count:rows.length});
    } catch(error) {
      const message=error instanceof Error ? error.message : 'Collection failed.';
      store.log(symbol,interval,0,message); results.push({symbol,error:message});
    }
  }
  return results;
}
