import { analyzeChart } from "./chart-analysis.ts";
import type { Candle } from "./market-scanner.ts";

export type SetupCheck = { name:string; direction:"Up"|"Down"|"None"; status:"Confirmed"|"Waiting"|"Insufficient data"; reason:string; level:number|null };

// Evaluate the latest close against pivots already confirmed before that candle.
export function checkBreakoutSetup(candles:Candle[]):SetupCheck {
  const base={name:"Trend breakout",direction:"None" as const,level:null};
  if (candles.length<15) return {...base,status:"Insufficient data",reason:"At least 15 closed candles are required."};
  const prior=candles.slice(0,-1), chart=analyzeChart(prior);
  const previous=prior.at(-1)!, latest=candles.at(-1)!;
  if (chart.trend!=="Uptrend" && chart.trend!=="Downtrend")
    return {...base,status:"Waiting",reason:"Confirmed pivots do not establish a directional trend."};
  const up=chart.trend==="Uptrend";
  const pivot=chart.swings.filter(s=>s.kind===(up?"high":"low")).at(-1);
  if (!pivot) return {...base,status:"Waiting",reason:"No confirmed breakout level."};
  const crossed=up?previous.close<=pivot.price && latest.close>pivot.price:previous.close>=pivot.price && latest.close<pivot.price;
  return {name:base.name,direction:up?"Up":"Down",level:pivot.price,status:crossed?"Confirmed":"Waiting",
    reason:crossed?"Latest close crossed the prior confirmed pivot in the trend direction.":"Waiting for a close through the prior confirmed pivot."};
}
