import { useEffect, useState } from "react";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { candleFreshness } from "@/lib/data-freshness";
import type { Candle } from "@/lib/market-scanner";
import type { Report } from "./MarketSyncMonitor";

export function SystemOverview({groups,syncReport}: {groups:Map<string,Candle[]>;syncReport:Report|null}) {
  const {data}=useAccountWorkspace();
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60000);return ()=>window.clearInterval(timer);},[]);
  const freshness=[...groups.values()].map(rows=>candleFreshness(rows,now));
  const positions=Object.values(data.paperLedgers || {}).filter(l=>l.units>0).length;
  const pending=Object.values(data.paperLimitOrders || {}).flat().filter(o=>o.status==="Pending").length;
  const upcoming=(data.marketEvents || []).filter(e=>Date.parse(e.time)>=now && Date.parse(e.time)<=now+86400000 && e.impact==="High").length;
  const checks=syncReport?.checks || [];
  const healthy=checks.filter(c=>c.status==="healthy").length;
  const reportAge=syncReport?now-Date.parse(syncReport.checkedAt):Infinity;
  const stats=[ ["Shared feeds healthy",syncReport?`${healthy} / ${checks.length}`:"Unknown"], ["Feeds needing review",syncReport?checks.length-healthy:"Unknown"], ["Loaded symbols",groups.size], ["Fresh datasets",freshness.filter(f=>f.status==="Fresh").length], ["Stale datasets",freshness.filter(f=>f.status==="Stale").length], ["Paper positions",positions], ["Pending paper orders",pending], ["High-impact events / 24h",upcoming], ["Saved decisions",(data.decisionRecords || []).length] ];
  function exportSnapshot() {
    const snapshot={generatedAt:new Date().toISOString(),sharedData:syncReport,workspace:{loadedSymbols:groups.size,paperPositions:positions,pendingPaperOrders:pending,highImpactEvents24h:upcoming,savedDecisions:(data.decisionRecords || []).length}};
    const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"}));
    const link=document.createElement("a"); link.href=url; link.download="smm-operations-snapshot.json"; link.click(); window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Operational Dashboard</h2>
      <button className="rounded-md border border-border px-3 py-1 text-sm" onClick={exportSnapshot}>Export snapshot</button></div>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{stats.map(([label,value])=><div key={label} className="rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="font-semibold text-lg">{value}</p></div>)}</div>
    <p className="text-xs text-muted-foreground">Shared feed check · {syncReport?new Date(syncReport.checkedAt).toLocaleString():"Not yet available"}{syncReport && reportAge>600000?" · Check is over 10 minutes old":""}. Workspace counts reflect your saved records. Calendar coverage depends on entered events.</p>
    {checks.some(c=>c.status!=="healthy") && <p className="text-sm text-loss">Review feeds · {checks.filter(c=>c.status!=="healthy").map(c=>c.symbol+" "+c.interval+" ("+c.status+")").join(", ")}</p>}
  </section>;
}
