import { useState } from "react";
import { convertEquityHistory, type FxReference } from "@/lib/fx-conversion";

export function HistoricalCurrencyPanel({points,initialFrom}:{points:{time:string;equity:number}[];initialFrom:string}) {
  const [history,setHistory]=useState<FxReference[]>([]);
  const [from,setFrom]=useState(initialFrom), [to,setTo]=useState("INR");
  const [loading,setLoading]=useState(false), [error,setError]=useState("");
  async function load() {
    setLoading(true); setError(""); setHistory([]);
    try {
      const response=await fetch("/api/fx-history");
      if (!response.ok) throw Error("Historical ECB rates are unavailable.");
      const data=await response.json();
      if (!Array.isArray(data.history) || !data.history.length) throw Error("No historical rates returned.");
      setHistory(data.history);
    } catch(e) { setError(e instanceof Error?e.message:"Historical rates unavailable."); }
    finally { setLoading(false); }
  }
  let result:ReturnType<typeof convertEquityHistory>|null=null, conversionError="";
  if (history.length) {
    try { result=convertEquityHistory(points,history,from,to); }
    catch(e) { conversionError=e instanceof Error?e.message:"Conversion unavailable."; }
  }
  const input="block w-full rounded-md border border-border bg-background px-3 py-2";
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <h2 className="font-semibold">Historical Currency Conversion</h2>
    <p className="text-sm text-muted-foreground">Convert the sampled backtest equity using the latest ECB reference date before each UTC day. Confirm the quote currency.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm">Quote currency<input className={input} maxLength={8} value={from} onChange={e=>setFrom(e.target.value.toUpperCase().trim())}/></label>
      <label className="text-sm">Account currency<input className={input} maxLength={8} value={to} onChange={e=>setTo(e.target.value.toUpperCase().trim())}/></label>
    </div>
    <button disabled={loading} onClick={()=>void load()} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">{loading?"Loading…":history.length?"Refresh historical rates":"Load historical rates"}</button>
    {(error || conversionError) && <p role="alert" className="text-sm text-loss">{error || conversionError}</p>}
    {result && <>
      <div className="grid gap-2 sm:grid-cols-3">
        {([["Final equity",result.final.toLocaleString(undefined,{maximumFractionDigits:2})+" "+to],["Return",result.returnPercent.toFixed(2)+"%"],["Sampled drawdown",result.maxDrawdown.toFixed(2)+"%"]] as const).map(([label,value])=><div key={label} className="rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="font-semibold">{value}</p></div>)}
      </div>
      <p className="text-xs text-muted-foreground">Rate dates {result.points[0].rateDate || "same currency"} to {result.points.at(-1)?.rateDate || "same currency"}. Daily reference rates are indicative. Missing or older than seven-day rates block conversion. Drawdown uses sampled equity points.</p>
    </>}
    <p className="text-xs text-muted-foreground">ECB does not provide USDT rates. This view covers the latest 90-day feed and does not model currency trading costs.</p>
  </section>;
}
