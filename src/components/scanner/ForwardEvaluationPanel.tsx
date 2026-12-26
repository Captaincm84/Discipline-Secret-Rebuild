import { useEffect, useMemo, useState } from "react";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { candleFreshness } from "@/lib/data-freshness";
import { evaluateForward, forwardKey, FORWARD_HORIZONS, type ForwardEvaluation } from "@/lib/forward-evaluation";
import type { Candle } from "@/lib/market-scanner";

export function ForwardEvaluationPanel({symbol,candles}:{symbol:string;candles:Candle[]}) {
  const {data,update}=useAccountWorkspace();
  const [horizon,setHorizon]=useState(3), [automatic,setAutomatic]=useState(false);
  const [now,setNow]=useState(Date.now), [message,setMessage]=useState("");
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60000);return ()=>window.clearInterval(timer);},[]);
  const checks=useMemo(()=>{
    const interval=candleFreshness(candles,now).intervalMs;
    return (data.decisionRecords || []).filter(r=>r.symbol===symbol && r.decision==="Review long setup").map(record=>{
      const key=forwardKey(record.id,horizon), saved=data.forwardEvaluations?.[key];
      return {record,key,saved,check:saved?null:evaluateForward(record,candles,interval,horizon,now)};
    });
  },[data.decisionRecords,data.forwardEvaluations,symbol,candles,horizon,now]);
  const ready=checks.flatMap(c=>c.check?.status==="Ready"?[[c.key,c.check.result] as const]:[]);
  const saved=checks.flatMap(c=>c.saved?[c.saved]:[]);
  function saveReady() {
    if (!ready.length) {setMessage("No complete forward windows to save.");return;}
    update({forwardEvaluations:{...data.forwardEvaluations,...Object.fromEntries(ready)}});
    setMessage("Saved "+ready.length+" forward evaluations.");
  }
  useEffect(()=>{
    if (automatic && ready.length && !document.hidden) {
      update({forwardEvaluations:{...data.forwardEvaluations,...Object.fromEntries(ready)}});
      setMessage("Saved "+ready.length+" forward evaluations.");
    }
  },[automatic,ready,data.forwardEvaluations,update]);
  function exportCsv() {
    const fields:(keyof ForwardEvaluation)[]=["decisionId","symbol","horizon","windowStart","windowEnd","referencePrice","endPrice","returnPercent","favorablePercent","adversePercent","evaluatedAt"];
    const csv=[fields.join(","),...saved.map(r=>fields.map(f=>'"'+String(r[f]).replace(/"/g,'""')+'"').join(","))].join("\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
    const link=document.createElement("a");link.href=url;link.download="forward-evaluation-"+symbol+".csv";link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <h2 className="font-semibold">Forward Paper Evaluation · {symbol}</h2>
    <p className="text-sm text-muted-foreground">Observe later closed candles for saved “Review long setup” snapshots. The saved close is a reference price, with no assumed trade execution or costs.</p>
    <label className="block text-sm">Forward horizon <select className="rounded-md border border-border bg-background px-3 py-1" value={horizon} onChange={e=>setHorizon(Number(e.target.value))}>{FORWARD_HORIZONS.map(n=><option key={n} value={n}>{n} candles</option>)}</select></label>
    <div className="flex flex-wrap gap-2">
      <button className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground" onClick={saveReady}>Save ready evaluations</button>
      <button disabled={!saved.length} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50" onClick={exportCsv}>Export CSV</button>
    </div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={automatic} onChange={e=>setAutomatic(e.target.checked)}/> Auto-save ready evaluations while this panel is open</label>
    <p className="text-xs text-muted-foreground">Longer horizons need more later candles in the matching timeframe. Enable scanner refresh to keep the loaded data current. Results observe price movement only and include no fill, fees or conversion assumptions. Older snapshots without a reference price cannot be evaluated.</p>
    {message && <p role="status" className="text-sm">{message}</p>}
    <p className="text-sm">{saved.length} saved · {ready.length} ready · {checks.filter(c=>c.check?.status==="Waiting").length} waiting · {checks.filter(c=>c.check?.status==="Missing history").length} missing history · {checks.filter(c=>c.check?.status==="Legacy snapshot").length} legacy</p>
    {saved.slice(-20).reverse().map(r=><div key={r.decisionId} className="border-t border-border pt-2 text-sm">
      <p>{new Date(r.windowStart).toLocaleString()} · Move {r.returnPercent.toFixed(2)}%</p>
      <p className="text-xs text-muted-foreground">Favorable {r.favorablePercent.toFixed(2)}% · Adverse {r.adversePercent.toFixed(2)}% · {r.referencePrice} → {r.endPrice}</p>
    </div>)}
  </section>;
}
