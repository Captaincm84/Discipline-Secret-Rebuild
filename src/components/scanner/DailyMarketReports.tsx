import { useEffect, useState } from "react";

type Row={report_day:string;symbol:string;interval_name:string;candle_count:number;missing_count:number;latest_open_time:number|null;status:string};
export function DailyMarketReports() {
  const [rows,setRows]=useState<Row[]>([]);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);
    void (async()=>{
      try {
        const response=await fetch("/api/market-reports",{signal:controller.signal});
        if (!response.ok) throw Error("Daily reports are not available. Complete the Supabase report setup.");
        const data=await response.json();
        if (!Array.isArray(data.rows)) throw Error("Unexpected report response.");
        if (!controller.signal.aborted) { setRows(data.rows); setError(""); }
      } catch(e) { if (!controller.signal.aborted) {setRows([]);setError(e instanceof Error?e.message:"Report load failed.");} }
      finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return ()=>controller.abort();
  },[refresh]);
  const days=[...new Set(rows.map(r=>r.report_day))];
  function exportReport() {
    const fields: (keyof Row)[]=["report_day","symbol","interval_name","candle_count","missing_count","latest_open_time","status"];
    const csv=[fields.join(","),...rows.map(r=>fields.map(f=>'"'+String(r[f]??"").replace(/"/g,'""')+'"').join(","))].join("\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
    const link=document.createElement("a"); link.href=url;link.download="daily-market-reports.csv";link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <h2 className="font-semibold">Daily Market Reports</h2>
    <p className="text-xs text-muted-foreground">Shared market summaries saved daily at 00:10 UTC after the Supabase report job is enabled. Up to seven days are shown.</p>
    <div className="flex gap-2"><button className="rounded-md border border-border px-3 py-1 text-sm" disabled={loading} onClick={()=>setRefresh(n=>n+1)}>{loading?"Loading…":"Refresh reports"}</button>
      <button className="rounded-md border border-border px-3 py-1 text-sm disabled:opacity-50" disabled={!rows.length} onClick={exportReport}>Export CSV</button></div>
    {error && <p role="status" className="text-sm text-muted-foreground">{error}</p>}
    {!loading && !error && !rows.length && <p className="text-sm">No daily reports saved yet.</p>}
    {days.map(day=>{
      const entries=rows.filter(r=>r.report_day===day);
      return <div key={day} className="border-t border-border pt-2 text-sm">
        <p>{day} UTC · {entries.filter(r=>r.status==="healthy").length} / {entries.length} healthy</p>
        {entries.some(r=>r.status!=="healthy") && <p className="text-loss">{entries.filter(r=>r.status!=="healthy").map(r=>r.symbol+" "+r.interval_name+" "+r.status).join(" · ")}</p>}
      </div>;
    })}
  </section>;
}
