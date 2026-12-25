import { useEffect, useState } from "react";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { candleFreshness } from "@/lib/data-freshness";
import type { Candle } from "@/lib/market-scanner";

export function SystemOverview({groups}: {groups:Map<string,Candle[]>}) {
  const {data}=useAccountWorkspace();
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60000);return ()=>window.clearInterval(timer);},[]);
  const freshness=[...groups.values()].map(rows=>candleFreshness(rows,now));
  const positions=Object.values(data.paperLedgers || {}).filter(l=>l.units>0).length;
  const pending=Object.values(data.paperLimitOrders || {}).flat().filter(o=>o.status==="Pending").length;
  const upcoming=(data.marketEvents || []).filter(e=>Date.parse(e.time)>=now && Date.parse(e.time)<=now+86400000 && e.impact==="High").length;
  const stats=[ ["Loaded symbols",groups.size], ["Fresh datasets",freshness.filter(f=>f.status==="Fresh").length], ["Stale datasets",freshness.filter(f=>f.status==="Stale").length], ["Paper positions",positions], ["Pending paper orders",pending], ["High-impact events / 24h",upcoming], ["Saved decisions",(data.decisionRecords || []).length] ];
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3"><h2 className="font-semibold">System Overview</h2>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{stats.map(([label,value])=><div key={label} className="rounded-md border border-border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="font-semibold text-lg">{value}</p></div>)}</div>
    <p className="text-xs text-muted-foreground">Current browser data and saved workspace records. Calendar coverage depends on the events you entered.</p>
  </section>;
}
