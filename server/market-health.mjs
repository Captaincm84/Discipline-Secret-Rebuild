import { symbols, intervals, parseClosedKlines } from '../tools/collector/binance-feed.mjs';

const durations={'15m':900000,'1h':3600000,'4h':14400000,'1d':86400000};

export function assessMarketRows(symbol,interval,rows,now=Date.now()) {
  const duration=durations[interval];
  const result={symbol,interval,status:'unavailable',count:0,invalid:0,duplicates:0,missing:0,latestClose:null};
  if (!duration || !Array.isArray(rows) || !rows.length) return result;
  const times=[];
  for (const row of rows) {
    try {
      const time=Number(row.open_time);
      const candle=[time,row.open,row.high,row.low,row.close,row.volume,time+duration-1];
      if (time%duration!==0 || parseClosedKlines([candle],now).length!==1) throw Error('Invalid candle');
      times.push(time);
    } catch { result.invalid++; }
  }
  const unique=[...new Set(times)].sort((a,b)=>a-b);
  result.count=times.length; result.duplicates=times.length-unique.length;
  for (let i=1;i<unique.length;i++) result.missing+=Math.max(0,Math.round((unique[i]-unique[i-1])/duration)-1);
  if (!unique.length) { result.status='warning'; return result; }
  result.latestClose=new Date(unique.at(-1)+duration).toISOString();
  const stale=now-(unique.at(-1)+duration)>duration*2;
  result.status=stale?'stale':result.invalid || result.duplicates || result.missing || unique.length<21?'warning':'healthy';
  return result;
}

export async function marketHealth(fetcher=fetch,env=process.env,now=Date.now()) {
  const base=env.VITE_SUPABASE_URL, key=env.VITE_SUPABASE_ANON_KEY;
  const checks=await Promise.all(symbols.flatMap(symbol=>intervals.map(async interval=>{
    if (!base || !key) return assessMarketRows(symbol,interval,null,now);
    try {
      const url=new URL('/rest/v1/smm_market_candles',base);
      url.search=new URLSearchParams({select:'open_time,open,high,low,close,volume',symbol:'eq.'+symbol,interval_name:'eq.'+interval,order:'open_time.desc',limit:'100'}).toString();
      const response=await fetcher(url,{headers:{apikey:key},signal:AbortSignal.timeout(5000)});
      return assessMarketRows(symbol,interval,response.ok?await response.json():null,now);
    } catch { return assessMarketRows(symbol,interval,null,now); }
  })));
  return {checkedAt:new Date(now).toISOString(),checks};
}
