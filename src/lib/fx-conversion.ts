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

export function convertEquityHistory(points:{time:string;equity:number}[],history:FxReference[],from:string,to:string) {
  if (!points.length || !/^[A-Z0-9]{3,8}$/.test(from) || !/^[A-Z0-9]{3,8}$/.test(to))
    throw Error("Enter valid currencies and an equity history.");
  const sorted=[...history].sort((a,b)=>a.date.localeCompare(b.date));
  const converted:{time:string;equity:number;rateDate:string|null}[]=[];
  let previous=-Infinity, peak=0, maxDrawdown=0;
  for (const point of points) {
    const time=Date.parse(point.time);
    if (!Number.isFinite(time) || time<previous || !Number.isFinite(point.equity) || point.equity<0)
      throw Error("Invalid or unordered equity history.");
    previous=time;
    let rate=1, rateDate:string|null=null;
    if (from!==to) {
      const day=new Date(time).toISOString().slice(0,10);
      // A previous UTC date avoids using a same-day rate before publication.
      const ref=[...sorted].reverse().find(r=>r.date<day);
      const age=ref ? Date.parse(day)-Date.parse(ref.date) : Infinity;
      const cross=referenceRate(ref || null,from,to);
      if (!ref || !Number.isFinite(age) || age>7*86400000 || cross===null)
        throw Error("No recent prior ECB rate for "+from+"/"+to+" on "+day+".");
      rate=cross; rateDate=ref.date;
    }
    const equity=convertCurrency(point.equity,rate);
    if (!Number.isFinite(equity)) throw Error("Converted equity is outside the supported range.");
    peak=Math.max(peak,equity);
    if (peak>0) maxDrawdown=Math.max(maxDrawdown,(peak-equity)/peak*100);
    converted.push({time:point.time,equity,rateDate});
  }
  const first=converted[0].equity, final=converted.at(-1)!.equity;
  if (first<=0) throw Error("Initial equity must be positive.");
  return {points:converted,final,returnPercent:(final/first-1)*100,maxDrawdown};
}
