import type {Candle} from "./candle";

/** Synthetic candles for the clearly labelled read-only demo, never a live quote. */
export function demoCandles(symbol:string,interval:string,count=5000,now=Date.now()):Candle[] {
 const step=({"5m":300000,"15m":900000,"1h":3600000,"4h":14400000,"1d":86400000} as Record<string,number>)[interval]||3600000;
 const base=({BTCUSDT:60000,ETHUSDT:3000,SOLUSDT:150,XAUUSD:2650,EURUSD:1.08,GBPUSD:1.25,USDJPY:150} as Record<string,number>)[symbol]||100;
 const end=Math.floor(now/step)*step,start=end-count*step;
 let previous=base;
 return Array.from({length:count},(_,i)=>{
   const close=base*(1+Math.sin(i/12)*.01+Math.sin(i/3)*.003+i*.000005),open=previous;
   previous=close;
   return {time:new Date(start+i*step).toISOString(),open,high:Math.max(open,close)*1.001,low:Math.min(open,close)*.999,close,volume:100+i%70};
 });
}
