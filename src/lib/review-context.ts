import { candleFreshness } from "./data-freshness.ts";
import { candleQuality } from "./candle-quality.ts";
import type { Candle } from "./market-scanner.ts";

export function marketReview(candles:Candle[],now=Date.now()) {
  const freshness=candleFreshness(candles,now), quality=candleQuality(candles);
  const pass=quality.count>=21 && freshness.status==="Fresh" && !quality.invalid && !quality.duplicates && !quality.outOfOrder && !quality.largeGaps;
  return {pass,detail:!pass && freshness.status!=="Fresh"?"Candle freshness: "+freshness.status:
    !pass?"Candle quality or history needs review":"Fresh candles with consistent timestamps"};
}

export function plannedPaperRisk(entry:number,stop:number,quantity:number,equity:number,budgetPercent:number,maxPercent:number) {
  const valid=[entry,stop,quantity,equity,budgetPercent,maxPercent].every(n=>Number.isFinite(n)&&n>0)
    && stop<entry && budgetPercent<=maxPercent && maxPercent<=100;
  if (!valid) return {pass:false,percent:null,detail:"Enter a valid long stop, quantity, equity and risk limits."};
  const percent=(entry-stop)*quantity/equity*100;
  return {pass:percent<=budgetPercent,percent,detail:percent<=budgetPercent?"Planned stop risk is within budget":"Planned stop risk exceeds the proposed budget"};
}

export function reviewedNews(selection:"Unknown"|"Clear"|"High impact",reviewedAt:number|null,now=Date.now()) {
  if (selection!=="Clear") return selection;
  return reviewedAt!==null && now>=reviewedAt && now-reviewedAt<=1800000?"Clear":"Unknown";
}
