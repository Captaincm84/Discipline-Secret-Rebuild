import { useEffect, useState } from "react";

export type Check = { symbol:string; interval:string; status:"healthy"|"warning"|"stale"|"unavailable"; count:number; invalid:number; duplicates:number; missing:number; latestClose:string|null };
export type Report = { checkedAt:string; checks:Check[] };

export function MarketSyncMonitor({onReport}:{onReport:(report:Report)=>void}) {
  const [report,setReport]=useState<Report|null>(null);
  const [error,setError]=useState("");
  const [refresh,setRefresh]=useState(0);
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let running=false;
    const load=async()=>{
      if (running || document.hidden) return;
      running=true; setLoading(true);
      try {
        const response=await fetch("/api/market-health",{signal:controller.signal});
        if (!response.ok) throw Error("Could not load market sync status.");
        const data=await response.json() as Report;
        if (!Array.isArray(data.checks) || !data.checkedAt) throw Error("Unexpected market sync response.");
        if (!controller.signal.aborted) { setReport(data); onReport(data); setError(""); }
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error?e.message:"Market sync check failed.");
      } finally { running=false; if (!controller.signal.aborted) setLoading(false); }
    };
    void load();
    const timer=window.setInterval(()=>void load(),300000);
    const visible=()=>{ if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange",visible);
    return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
  },[refresh,onReport]);
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Market Sync Monitor</h2>
      <button className="rounded-md border border-border px-3 py-1 text-sm disabled:opacity-60" disabled={loading} onClick={()=>setRefresh(n=>n+1)}>{loading?"Checking…":"Refresh status"}</button>
    </div>
    <p className="text-xs text-muted-foreground">Shared candle data · checks every 5 minutes while this page is open. Stale means the latest close is over two intervals old.</p>
    {error && <p role="alert" className="text-sm text-loss">{error}{report?" Showing the last successful check.":""}</p>}
    {!report && !error && <p role="status" className="text-sm">Checking shared data…</p>}
    {report && <>
      <p className="text-sm" role="status">{report.checks.filter(c=>c.status==="healthy").length} / {report.checks.length} healthy · Checked {new Date(report.checkedAt).toLocaleString()}</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm tabular-nums">
        <thead className="text-muted-foreground"><tr>{["Symbol","Interval","Status","Candles","Missing","Invalid / duplicates","Latest close"].map(h=><th className="p-2 whitespace-nowrap" key={h}>{h}</th>)}</tr></thead>
        <tbody>{report.checks.map(c=><tr className="border-t border-border" key={c.symbol+c.interval}>
          <td className="p-2">{c.symbol}</td><td className="p-2">{c.interval}</td>
          <td className={c.status==="healthy"?"p-2 text-profit":"p-2 text-loss"}>{c.status}</td>
          <td className="p-2">{c.count}</td><td className="p-2">{c.missing}</td><td className="p-2">{c.invalid} / {c.duplicates}</td>
          <td className="p-2 whitespace-nowrap">{c.latestClose?new Date(c.latestClose).toLocaleString():"—"}</td>
        </tr>)}</tbody>
      </table></div>
    </>}
    <p className="text-xs text-muted-foreground">Unavailable means the shared data could not be read or has no rows. This checks candle data and does not show database job logs.</p>
  </section>;
}
