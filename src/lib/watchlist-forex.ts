type Tick={bid:number;ask:number;time:number|string};
export type ForexSnapshot={paper_market?:Record<string,{broker_symbol?:string;quote?:Tick|null;candles?:Record<string,number[][]>}>;quotes?:Array<Tick&{symbol:string}>};
function matchesBrokerSymbol(broker:string,symbol:string){const name=broker.toUpperCase(),base=symbol.toUpperCase();return name===base||name.startsWith(base)&&((name.length===base.length+1)||name.slice(base.length).startsWith("."));}
export function watchForexQuote(symbol:string,snapshot:ForexSnapshot|undefined,now=Date.now()){
 const markets=Object.entries(snapshot?.paper_market||{}).filter(([key,data])=>matchesBrokerSymbol(key,symbol)||data.broker_symbol&&matchesBrokerSymbol(data.broker_symbol,symbol));
 const market=snapshot?.paper_market?.[symbol]||(markets.length===1?markets[0][1]:undefined);
 const exact=(snapshot?.quotes||[]).filter(q=>q.symbol.toUpperCase()===symbol.toUpperCase());
 const other=(snapshot?.quotes||[]).filter(q=>matchesBrokerSymbol(q.symbol,symbol));
 const fallback=exact.length===1?exact[0]:other.length===1?other[0]:undefined;
 const ticks=[market?.quote,fallback].flatMap(q=>{
  if(!q||![q.bid,q.ask].every(Number.isFinite)||q.bid<=0||q.ask<q.bid)return [];
  const stamp=typeof q.time==="number"?q.time*1000:Date.parse(q.time);
  return Number.isFinite(stamp)&&stamp>0&&stamp<=now+5000?[{...q,stamp}]:[];
 }).sort((a,b)=>b.stamp-a.stamp);
 const q=ticks[0],last=q?(q.bid+q.ask)/2:null;
 const daily=market?.candles?.["1d"]?.at(-1),prior=daily?.[4];
 const validPrior=Number.isFinite(prior)&&Number(prior)>0;
 return {symbol,market:"Forex" as const,last,change:last!==null&&validPrior?last-Number(prior):null,percent:last!==null&&validPrior?100*(last-Number(prior))/Number(prior):null,volume:Number.isFinite(daily?.[5])?daily![5]:null,at:q?new Date(q.stamp).toISOString():undefined,source:"MT5 · broker quote; daily tick volume",error:q?(now-q.stamp>120000?"Stale MT5 quote · reconnect connector or check market hours":undefined):"MT5 quote unavailable for this symbol"};
}
