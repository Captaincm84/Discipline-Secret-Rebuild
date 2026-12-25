import type { PaperFill } from "./paper-ledger.ts";

export type PaperCosts={feeBps:number;slippageBps:number};
export const zeroPaperCosts:PaperCosts={feeBps:0,slippageBps:0};

export function withPaperCosts(fill:PaperFill,costs:PaperCosts,limitPrice?:number):PaperFill {
  if (![costs.feeBps,costs.slippageBps].every(n=>Number.isFinite(n)&&n>=0&&n<1000)) throw Error("Costs must be between 0 and 999 bps.");
  const direction=fill.side==="Buy"?1:-1;
  let price=fill.price*(1+direction*costs.slippageBps/10000);
  if (limitPrice!==undefined) price=fill.side==="Buy"?Math.min(price,limitPrice):Math.max(price,limitPrice);
  const slippageBps=fill.price>0?(price/fill.price-1)*direction*10000:0;
  return {...fill,referencePrice:fill.price,slippageBps,price,fee:fill.quantity*price*costs.feeBps/10000};
}
