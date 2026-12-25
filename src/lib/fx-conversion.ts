export type FxReference={date:string;rates:Record<string,number>;source:string};
export function referenceRate(reference:FxReference|null,from:string,to:string):number|null {
  if (!reference || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return null;
  const a=reference.rates[from], b=reference.rates[to];
  return [a,b].every(n=>Number.isFinite(n)&&n>0)?b/a:null;
}
export function convertCurrency(amount:number,rate:number) {
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || rate<=0) throw Error("Enter a valid amount and positive conversion rate.");
  return amount*rate;
}
