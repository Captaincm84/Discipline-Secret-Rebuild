import type { PaperLedger, PaperFill } from "./paper-ledger.ts";

export type PortfolioMark = { price: number; quoteToAccount: number; asOf: string };
export type PortfolioLimits = { enabled: boolean; currency: string; capital: number; maxExposurePercent: number; marks: Record<string,PortfolioMark> };
export const defaultPortfolioLimits: PortfolioLimits = {enabled:false,currency:"USD",capital:10000,maxExposurePercent:50,marks:{}};

export function validatePortfolioLimits(config: PortfolioLimits) {
  if (!/^[A-Z]{3,8}$/.test(config.currency) || !Number.isFinite(config.capital) || config.capital<=0 || !Number.isFinite(config.maxExposurePercent) || config.maxExposurePercent<=0 || config.maxExposurePercent>100) throw Error("Enter a currency, positive capital and an exposure limit up to 100%.");
}

export function portfolioExposure(ledgers: Record<string,PaperLedger>, config: PortfolioLimits, now=Date.now(), override?: {symbol:string; price:number}) {
  validatePortfolioLimits(config);
  const missing: string[] = [], positions: {symbol:string; exposure:number}[]=[];
  for (const [symbol,ledger] of Object.entries(ledgers)) {
    if (ledger.units<=0) continue;
    const mark=config.marks[symbol], time=Date.parse(mark?.asOf || "");
    const price=override?.symbol===symbol ? override.price : mark?.price;
    if (!mark || !Number.isFinite(time) || now-time>86400000 || time>now+300000 || !Number.isFinite(price) || price<=0 || !Number.isFinite(mark.quoteToAccount) || mark.quoteToAccount<=0) { missing.push(symbol); continue; }
    positions.push({symbol,exposure:ledger.units*price*mark.quoteToAccount});
  }
  const total=positions.reduce((sum,p)=>sum+p.exposure,0);
  return {positions,missing,total:missing.length ? null : total,limit:config.capital*config.maxExposurePercent/100};
}

export function checkPortfolioBuy(symbol: string, fill: PaperFill, ledgers: Record<string,PaperLedger>, config: PortfolioLimits, now=Date.now()) {
  if (!config.enabled || fill.side === "Sell") return;
  const mark=config.marks[symbol], time=Date.parse(mark?.asOf || "");
  if (!mark || !Number.isFinite(time) || now-time>86400000 || time>now+300000 || !Number.isFinite(mark.quoteToAccount) || mark.quoteToAccount<=0) throw Error(`Add a current conversion mark for ${symbol}.`);
  const exposure=portfolioExposure(ledgers,config,now,{symbol,price:fill.price});
  if (exposure.total===null) throw Error(`Missing or stale portfolio marks: ${exposure.missing.join(", ")}.`);
  if (![fill.quantity,fill.price].every(n=>Number.isFinite(n)&&n>0)) throw Error("Invalid paper fill.");
  if (exposure.total+fill.quantity*fill.price*mark.quoteToAccount>exposure.limit) throw Error("Buy exceeds the cross-symbol portfolio exposure limit.");
}
