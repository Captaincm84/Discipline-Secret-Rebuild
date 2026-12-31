const cache=new Map();
export function parseSymbolSearch(query,market){
 if(typeof query!=="string"||query.trim().length<2||query.length>50||!/^[a-z0-9 ._-]+$/i.test(query)||!["India","US Stocks","Crypto"].includes(market))throw Error("Invalid symbol search");
 return {query:query.trim(),market};
}
export async function searchWatchSymbols(query,market,fetcher=fetch,env=process.env,now=Date.now()){
 ({query,market}=parseSymbolSearch(query,market));
 const key=market+":"+query.toLowerCase(),old=cache.get(key);if(old&&old.until>now)return old.rows;
 let rows=[];
 if(market==="Crypto"){
  let all=cache.get("crypto-catalog");
  if(!all||all.until<=now){const r=await fetcher("https://data-api.binance.vision/api/v3/exchangeInfo",{signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error("Symbol search unavailable");const d=await r.json();all={until:now+86400000,rows:(d.symbols||[]).filter(s=>s.status==="TRADING").map(s=>({symbol:s.symbol,name:s.baseAsset+" / "+s.quoteAsset}))};cache.set("crypto-catalog",all);}
  rows=all.rows.filter(s=>(s.symbol+" "+s.name).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(b.symbol.endsWith("USDT"))-Number(a.symbol.endsWith("USDT"))).slice(0,10);
 }else if(env.MARKETSTACK_API_KEY){
  const url=new URL("https://api.marketstack.com/v2/tickers");url.search=new URLSearchParams({access_key:env.MARKETSTACK_API_KEY,search:query,limit:"30",...(market==="India"?{exchange:"XNSE"}:{})}).toString();
  const response=await fetcher(url,{signal:AbortSignal.timeout(6000)}),body=await response.json();if(!response.ok||!Array.isArray(body.data))throw Error("Symbol search unavailable");
  rows=body.data.filter(s=>market==="India"?(s.symbol?.endsWith(".NS")||s.stock_exchange?.mic==="XNSE"):(s.stock_exchange?.country_code==="US"||["XNAS","XNYS","ARCX","BATS"].includes(s.stock_exchange?.mic))).map(s=>({symbol:market==="India"&&!s.symbol.endsWith(".NS")?s.symbol+".NS":s.symbol,name:String(s.name||s.symbol).slice(0,100)})).filter(s=>/^[A-Z0-9._-]{1,32}$/.test(s.symbol)).slice(0,10);
 }
 if(cache.size>500)cache.delete(cache.keys().next().value);
 cache.set(key,{rows,until:now+86400000});return rows;
}
