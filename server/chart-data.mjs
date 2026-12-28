const intervals = { "1":"1min", "5":"5min", "15":"15min", "60":"1h", "240":"4h", D:"1day", W:"1week" };
const cache = new Map();

export function chartRequest(symbol, interval) {
  if (typeof symbol !== "string" || !Object.hasOwn(intervals, interval)) return null;
  const match=symbol.match(/^(NASDAQ|NYSE|NSE|FX|OANDA):([A-Z0-9]{2,20})$/);
  if (!match) return null;
  const [,market,ticker]=match;
  if (market==="FX" || market==="OANDA") {
    if (!/^[A-Z]{6}$/.test(ticker)) return null;
    return {symbol:ticker.slice(0,3)+"/"+ticker.slice(3),interval:intervals[interval]};
  }
  return {symbol:ticker,exchange:market,interval:intervals[interval]};
}

export function parseChartData(values) {
  if (!Array.isArray(values)) return [];
  return values.flatMap(row=>{
    const stamp=String(row.datetime || "");
    const time=Date.parse(stamp.includes("T") ? stamp : stamp.replace(" ","T")+"Z");
    const [open,high,low,close,volume]=[row.open,row.high,row.low,row.close,row.volume || 0].map(Number);
    if (!Number.isFinite(time) || ![open,high,low,close,volume].every(Number.isFinite) || low<=0 ||
      high<Math.max(open,close) || low>Math.min(open,close) || volume<0) return [];
    return [{time:new Date(time).toISOString(),open,high,low,close,volume}];
  }).sort((a,b)=>Date.parse(a.time)-Date.parse(b.time));
}

export async function chartDataHandler(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  if (req.method!=="GET") return res.status(405).json({error:"Use GET."});
  const request=chartRequest(req.query?.symbol,req.query?.interval);
  if (!request) return res.status(400).json({error:"Unsupported chart symbol or timeframe."});
  const token=req.headers.authorization;
  const url=(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/,"");
  const anon=process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!token?.startsWith("Bearer ") || !url || !anon) return res.status(401).json({error:"Sign in to load this chart."});
  try {
    const identity=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:token},signal:AbortSignal.timeout(10000)});
    if (!identity.ok || !(await identity.json()).id) return res.status(401).json({error:"Sign in again to load this chart."});
    const key=process.env.TWELVE_DATA_API_KEY;
    if (!key) return res.status(503).json({code:"NOT_CONFIGURED",error:"Market data connection is not configured."});
    const cacheKey=JSON.stringify(request), saved=cache.get(cacheKey);
    if (saved && Date.now()-saved.at<60000) return res.status(200).json(saved.data);
    const endpoint=new URL("https://api.twelvedata.com/time_series");
    for (const [name,value] of Object.entries({...request,outputsize:"100",timezone:"UTC",apikey:key})) endpoint.searchParams.set(name,value);
    const response=await fetch(endpoint,{signal:AbortSignal.timeout(12000)});
    const payload=await response.json();
    if (!response.ok || payload.status==="error") return res.status(502).json({error:"Market data is unavailable for this symbol or plan."});
    const candles=parseChartData(payload.values);
    if (!candles.length) return res.status(502).json({error:"No market candles are available."});
    const data={candles,updatedAt:new Date().toISOString()};
    if (cache.size>=200) cache.delete(cache.keys().next().value);
    cache.set(cacheKey,{at:Date.now(),data});
    return res.status(200).json(data);
  } catch { return res.status(502).json({error:"Market data could not be loaded. Try again later."}); }
}
