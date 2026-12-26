import { candleFreshness } from "./data-freshness.ts";
import { candleQuality } from "./candle-quality.ts";
import type { Candle } from "./market-scanner.ts";

export function marketReview(candles:Candle[],now=Date.now()) {
  const freshness=candleFreshness(candles,now), quality=candleQuality(candles);
  const pass=quality.count>=21 && freshness.status==="Fresh" && !quality.invalid && !quality.duplicates && !quality.outOfOrder && !quality.largeGaps;
  return {pass,detail:!pass && freshness.status!=="Fresh"?"Candle freshness: "+freshness.status:
    !pass?"Candle quality or history needs review":"Fresh candles with consistent timestamps"};
}

export type PaperRiskCosts = { feeBps:number; spreadBps:number; slippageBps:number; gapBps:number };
const zeroRiskCosts:PaperRiskCosts={feeBps:0,spreadBps:0,slippageBps:0,gapBps:0};
export function plannedPaperRisk(entry:number,stop:number,quantity:number,equity:number,budgetPercent:number,maxPercent:number,costs:PaperRiskCosts=zeroRiskCosts) {
  const valid=[entry,stop,quantity,equity,budgetPercent,maxPercent].every(n=>Number.isFinite(n)&&n>0)
    && stop<entry && budgetPercent<=maxPercent && maxPercent<=100
    && [costs.feeBps,costs.spreadBps,costs.slippageBps,costs.gapBps].every(n=>Number.isFinite(n)&&n>=0&&n<1000);
  if (!valid) return {pass:false,percent:null,detail:"Enter valid long-stop inputs and costs from 0 to under 1,000 bps."};
  const fee=costs.feeBps/10000, friction=(costs.spreadBps/2+costs.slippageBps)/10000;
  const entryCost=entry*(1+friction)*(1+fee);
  const stopProceeds=stop*(1-friction)*(1-costs.gapBps/10000)*(1-fee);
  const percent=(entryCost-stopProceeds)*quantity/equity*100;
  if (!Number.isFinite(percent)) return {pass:false,percent:null,detail:"Risk estimate is outside the supported range."};
  return {pass:percent<=budgetPercent,percent,detail:percent<=budgetPercent?"Estimated stop risk is within budget":"Estimated stop risk exceeds the proposed budget"};
}

export function reviewedNews(selection:"Unknown"|"Clear"|"High impact",reviewedAt:number|null,now=Date.now()) {
  if (selection!=="Clear") return selection;
  return reviewedAt!==null && now>=reviewedAt && now-reviewedAt<=1800000?"Clear":"Unknown";
}
