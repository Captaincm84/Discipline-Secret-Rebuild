import type { DecisionRecord } from "./decision-journal.ts";
import type { Candle } from "./market-scanner.ts";

export type ForwardEvaluation={decisionId:string;symbol:string;horizon:number;evaluatedAt:string;windowStart:string;windowEnd:string;
  referencePrice:number;endPrice:number;returnPercent:number;favorablePercent:number;adversePercent:number};
export type ForwardCheck={status:"Ready";result:ForwardEvaluation}|{status:"Waiting"|"Missing history"|"Legacy snapshot"|"Skipped"};
export const FORWARD_HORIZONS=[1,3,5,10,20,30,60] as const;

export function evaluateForward(record:DecisionRecord,candles:Candle[],intervalMs:number,horizon:number,now=Date.now()):ForwardCheck {
  if (!(FORWARD_HORIZONS as readonly number[]).includes(horizon)) throw Error("Use a supported forward horizon.");
  if (record.decision!=="Review long setup") return {status:"Skipped"};
  const saved=Date.parse(record.savedAt), anchor=Date.parse(record.candleTime), price=record.referencePrice;
  if (!Number.isFinite(saved) || !Number.isFinite(anchor) || !price || !Number.isFinite(price) || price<=0 ||
    !record.intervalMs || !Number.isFinite(record.intervalMs) || record.intervalMs<=0) return {status:"Legacy snapshot"};
  if (intervalMs!==record.intervalMs || saved<anchor || !Number.isFinite(now)) return {status:"Missing history"};
  const step=record.intervalMs;
  // Start with the first full candle opening at or after the saved decision.
  const start=anchor+Math.ceil((saved-anchor)/step)*step, end=start+horizon*step;
  if (now<end) return {status:"Waiting"};
  const byTime=new Map<number,Candle>();
  for (const c of candles) {
    const t=Date.parse(c.time);
    if (t>=start && t<end && byTime.has(t)) return {status:"Missing history"};
    byTime.set(t,c);
  }
  const window=Array.from({length:horizon},(_,i)=>byTime.get(start+i*step));
  if (window.some(c=>!c || ![c.open,c.high,c.low,c.close].every(n=>Number.isFinite(n)&&n>0) ||
    c.high<Math.max(c.open,c.close) || c.low>Math.min(c.open,c.close))) return {status:"Missing history"};
  const complete=window as Candle[], endPrice=complete.at(-1)!.close;
  return {status:"Ready",result:{decisionId:record.id,symbol:record.symbol,horizon,evaluatedAt:new Date(now).toISOString(),
    windowStart:new Date(start).toISOString(),windowEnd:new Date(end).toISOString(),referencePrice:price,endPrice,
    returnPercent:(endPrice/price-1)*100,favorablePercent:Math.max(0,...complete.map(c=>(c.high/price-1)*100)),
    adversePercent:Math.max(0,...complete.map(c=>(1-c.low/price)*100))}};
}

export function forwardKey(id:string,horizon:number) { return id+":"+horizon; }
