const cache=new Map();
const capabilities=new Map();
async function intradayQuotes(stocks,fetcher,key,now){
 if(!stocks.length)return {rows:[],interval:null};
 const saved=capabilities.get(key);
 if(saved&&saved.until>now&&!saved.interval)return {rows:[],interval:null};
 const intervals=saved?.until>now?[saved.interval]:["1min","15min"];
 for(const interval of intervals){
  try{
   const url=new URL("https://api.marketstack.com/v2/intraday/latest");
   url.search=new URLSearchParams({access_key:key,symbols:stocks.map(s=>s.symbol).join(","),interval,limit:String(stocks.length)}).toString();
   const response=await fetcher(url,{signal:AbortSignal.timeout(6000)}),body=await response.json();
   if(response.ok&&Array.isArray(body.data)&&body.data.length){capabilities.set(key,{interval,until:now+86400000});return {rows:body.data,interval};}
  }catch{/* Keep the last EOD feed available if intraday is unsupported or temporarily unavailable. */}
 }
 capabilities.set(key,{interval:null,until:now+3600000});
 return {rows:[],interval:null};
}
export function parseWatchItems(raw){if(typeof raw!=="string"||raw.length>1500)throw Error("Invalid symbols");const list=raw.split(",").filter(Boolean).map(x=>{const [market,symbol]=x.split(":");if(!["Crypto","India","US Stocks"].includes(market)||!symbol||!/^[A-Z0-9._-]{1,32}$/.test(symbol))throw Error("Invalid symbol");return {market,symbol};});if(list.length>20)throw Error("Use up to 20 symbols");return list;}
export async function fetchWatchQuotes(items,fetcher=fetch,env=process.env,now=Date.now()){
 const output=[],todo=[];for(const item of items){const old=cache.get(item.market+":"+item.symbol);if(old&&old.until>now)output.push(old.row);else todo.push(item);}
 const put=(item,row,ttl)=>{const value={...item,...row};cache.set(item.market+":"+item.symbol,{row:value,until:now+ttl});output.push(value);};
 await Promise.all(todo.filter(i=>i.market==="Crypto").map(async item=>{try{const response=await fetcher("https://data-api.binance.vision/api/v3/ticker/24hr?symbol="+encodeURIComponent(item.symbol),{signal:AbortSignal.timeout(6000)});if(!response.ok)throw Error();const d=await response.json();if(![d.lastPrice,d.priceChange,d.priceChangePercent,d.volume].every(v=>Number.isFinite(Number(v))))throw Error();put(item,{last:Number(d.lastPrice),change:Number(d.priceChange),percent:Number(d.priceChangePercent),volume:Number(d.volume),at:new Date(Number(d.closeTime)||now).toISOString(),source:"Binance · rolling 24h"},15000);}catch{output.push({...item,error:"Crypto feed unavailable"});}}));
 const stocks=todo.filter(i=>i.market!=="Crypto");if(stocks.length){if(!env.MARKETSTACK_API_KEY){stocks.forEach(i=>output.push({...i,error:"Marketstack key required"}));}else try{const url=new URL("https://api.marketstack.com/v2/eod");url.search=new URLSearchParams({access_key:env.MARKETSTACK_API_KEY,symbols:[...new Set(stocks.map(i=>i.symbol))].join(","),sort:"DESC",limit:String(stocks.length*2)}).toString();const response=await fetcher(url,{signal:AbortSignal.timeout(8000)});const body=await response.json();if(!response.ok||!Array.isArray(body.data))throw Error();for(const item of stocks){const rows=body.data.filter(d=>d.symbol===item.symbol&&Number.isFinite(Number(d.close))).sort((a,b)=>String(b.date).localeCompare(String(a.date)));if(!rows.length){output.push({...item,error:"Ticker not available on this Marketstack plan"});continue;}const current=rows[0],previous=rows.find(d=>d.date!==current.date);const close=Number(current.close),prior=previous?Number(previous.close):null;put(item,{last:close,change:prior===null?null:close-prior,percent:prior?100*(close-prior)/prior:null,volume:Number.isFinite(Number(current.volume))?Number(current.volume):null,at:current.date,source:"Marketstack · end of day"},8*3600000);}}catch{stocks.forEach(i=>output.push({...i,error:"Marketstack feed unavailable; check key, plan and ticker"}));}}
 // Intraday coverage is US-only and depends on the owner's Marketstack subscription.
 // Cached EOD data remains available without presenting it as a live tick.
 if(env.MARKETSTACK_API_KEY){
  const us=items.filter(i=>i.market==="US Stocks");
  const fresh=us.filter(i=>{const old=cache.get("intraday:"+i.symbol);return !old||old.until<=now;});
  const live=await intradayQuotes(fresh,fetcher,env.MARKETSTACK_API_KEY,now);
  for(const item of fresh){
   const q=live.rows.find(r=>r.symbol===item.symbol),last=q?.last??q?.close;
   if(!q||typeof q.date!=="string"||last===null||last===undefined||!Number.isFinite(Number(last))||Number(last)<=0||!Number.isFinite(Date.parse(q.date)))continue;
   const eod=output.find(r=>r.market===item.market&&r.symbol===item.symbol);
   const baseline=eod?.last!==undefined?(String(eod.at).slice(0,10)===q.date.slice(0,10)&&eod.change!==null?eod.last-eod.change:eod.last):null;
   const change=Number.isFinite(baseline)?Number(last)-baseline:null;
   cache.set("intraday:"+item.symbol,{until:now+(live.interval==="1min"?60000:15*60000),row:{...item,last:Number(last),change,percent:baseline&&change!==null?100*change/baseline:null,volume:q.volume!==null&&q.volume!==undefined&&Number.isFinite(Number(q.volume))?Number(q.volume):null,at:q.date,source:"Marketstack · intraday ("+live.interval+")"}});
  }
  for(const item of us){const live=cache.get("intraday:"+item.symbol);if(live&&live.until>now){const index=output.findIndex(r=>r.market===item.market&&r.symbol===item.symbol);if(index>=0)output[index]=live.row;}}
 }
 return output;
}
