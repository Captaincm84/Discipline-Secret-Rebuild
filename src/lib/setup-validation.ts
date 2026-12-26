import { checkBreakoutSetup } from "./chart-setups.ts";
import type { Candle } from "./market-scanner.ts";

// Forward returns are observations after a signal, with no assumed execution.
export function validateBreakouts(input:Candle[],horizon=3) {
  if (!Number.isInteger(horizon) || horizon<1 || horizon>60) throw Error("Use a horizon from 1 to 60 candles.");
  const candles=input.slice(-10000), split=Math.floor(candles.length*0.7);
  if (split<20 || candles.length-split<20+horizon) throw Error("Load at least 80 closed candles for chronological validation.");
  if (candles.some((c,i)=>!Number.isFinite(Date.parse(c.time)) || ![c.open,c.high,c.low,c.close].every(n=>Number.isFinite(n)&&n>0) || (i>0 && Date.parse(c.time)<=Date.parse(candles[i-1].time)))) throw Error("Candles must have valid prices and increasing timestamps.");
  function segment(from:number,to:number) {
    const returns:number[]=[]; let nextAllowed=from;
    for (let i=Math.max(15,from);i+horizon<to;i++) {
      if (i<nextAllowed) continue;
      const setup=checkBreakoutSetup(candles.slice(Math.max(0,i-119),i+1));
      if (setup.status!=="Confirmed" || setup.direction==="None") continue;
      const change=(candles[i+horizon].close/candles[i].close-1)*100;
      returns.push(setup.direction==="Up"?change:-change);
      nextAllowed=i+horizon;
    }
    return {signals:returns.length,meanPercent:returns.length?returns.reduce((a,b)=>a+b,0)/returns.length:null,
      positivePercent:returns.length?returns.filter(r=>r>0).length/returns.length*100:null};
  }
  return {count:candles.length,split,horizon,nonOverlapping:true,earlier:segment(0,split),holdout:segment(split,candles.length)};
}
