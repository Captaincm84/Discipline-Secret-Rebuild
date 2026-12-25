import { useEffect, useState } from "react";
import { convertCurrency, referenceRate, type FxReference } from "@/lib/fx-conversion";

export function CurrencyConverter({amount:fixedAmount,initialFrom="EUR"}:{amount?:number;initialFrom?:string}) {
  const [reference,setReference]=useState<FxReference|null>(null);
  const [error,setError]=useState("");
  const [from,setFrom]=useState(initialFrom), [to,setTo]=useState("USD");
  const [amount,setAmount]=useState("100"), [manual,setManual]=useState(false), [manualRate,setManualRate]=useState("");
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    void (async()=>{
      try {
        const response=await fetch("/api/fx-rates",{signal:controller.signal});
        if (!response.ok) throw Error("ECB reference rates unavailable.");
        const data=await response.json();
        if (!data.rates || !data.date) throw Error("Unexpected reference rates.");
        if (!controller.signal.aborted) {setReference(data);setError("");}
      } catch(e) {if (!controller.signal.aborted) {setReference(null);setError(e instanceof Error?e.message:"Reference rates unavailable.");}}
    })();
    return ()=>controller.abort();
  },[refresh]);
  const codes=[...new Set(["EUR","USD","GBP","JPY","INR","USDT",from,to,...Object.keys(reference?.rates || {})])].sort();
  const refRate=from===to?1:referenceRate(reference,from,to);
  const rate=manual?(manualRate.trim()?Number(manualRate):null):refRate;
  const value=fixedAmount??(amount.trim()?Number(amount):NaN);
  let converted:number|null=null;
  try { if (rate!==null) converted=convertCurrency(value,rate); } catch { /* Incomplete inputs. */ }
  const input="rounded-md border border-border bg-background px-3 py-2";
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <h2 className="font-semibold">Currency Conversion</h2>
    <div className="grid gap-2 sm:grid-cols-3">
      <label className="text-sm">Amount<input className={"block w-full "+input} type="number" step="any" value={fixedAmount===undefined?amount:String(fixedAmount)} readOnly={fixedAmount!==undefined} onChange={e=>setAmount(e.target.value)}/></label>
      <label className="text-sm">From<select className={"block w-full "+input} value={from} onChange={e=>setFrom(e.target.value)}>{codes.map(c=><option key={c}>{c}</option>)}</select></label>
      <label className="text-sm">To<select className={"block w-full "+input} value={to} onChange={e=>setTo(e.target.value)}>{codes.map(c=><option key={c}>{c}</option>)}</select></label>
    </div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={manual} onChange={e=>setManual(e.target.checked)}/> Use a manual rate</label>
    {manual && <label className="block text-sm">1 {from} in {to}<input className={"block "+input} type="number" min="0" step="any" value={manualRate} onChange={e=>setManualRate(e.target.value)}/></label>}
    <p className="text-sm" role="status">{converted===null?"Conversion unavailable. Enter a manual rate if needed.":converted.toLocaleString(undefined,{maximumFractionDigits:6})+" "+to}</p>
    <p className="text-xs text-muted-foreground">{reference?"ECB reference date "+reference.date+". ":""}{error} ECB rates are daily reference values, not executable prices. USDT requires a manual rate.</p>
    <button className="rounded-md border border-border px-3 py-1 text-sm" onClick={()=>setRefresh(n=>n+1)}>Refresh reference rates</button>
  </section>;
}
