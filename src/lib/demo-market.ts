import type {Candle} from "./candle";

/** Synthetic candles for the clearly labelled read-only demo, never a live quote. */
export function demoCandles(symbol:string,interval:string,count=5000,now=Date.now()):Candle[] {
 const step=({"5m":300000,"15m":900000,"1h":3600000,"4h":14400000,"1d":86400000} as Record<string,number>)[interval]||3600000;
 const base=({BTCUSDT:60000,ETHUSDT:3000,SOLUSDT:150,XAUUSD:2650,EURUSD:1.08,GBPUSD:1.25,USDJPY:150} as Record<string,number>)[symbol]||100;
 const end=Math.floor(now/step)*step,start=end-count*step;
 let previous=base,seed=Array.from(symbol+interval).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,2026);
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 return Array.from({length:count},(_,i)=>{
   const open=previous,close=open*(1+(random()-.5)*.006+Math.sin(i/17)*.0003);
   const wick=open*(.0002+random()*.0007);
   previous=close;
   return {time:new Date(start+i*step).toISOString(),open,high:Math.max(open,close)+wick,low:Math.min(open,close)-wick,close,volume:100+i%70};
 });
}
