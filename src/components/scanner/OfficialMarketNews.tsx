import { useEffect, useState } from "react";

type NewsItem={title:string;url:string;publishedAt:string;source:string};
export function OfficialMarketNews() {
  const [items,setItems]=useState<NewsItem[]>([]);
  const [checked,setChecked]=useState("");
  const [error,setError]=useState("");
  const [refresh,setRefresh]=useState(0);
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    const controller=new AbortController(); let running=false;
    const load=async()=>{
      if (running || document.hidden) return;
      running=true;setLoading(true);
      try {
        const response=await fetch("/api/market-news",{signal:controller.signal});
        if (!response.ok) throw Error("Federal Reserve feed is temporarily unavailable.");
        const data=await response.json();
        if (!Array.isArray(data.items)) throw Error("Unexpected news response.");
        if (!controller.signal.aborted) {setItems(data.items);setChecked(data.checkedAt);setError("");}
      } catch(e) {if (!controller.signal.aborted) setError(e instanceof Error?e.message:"News unavailable.");}
      finally {running=false;if (!controller.signal.aborted) setLoading(false);}
    };
    void load();
    const timer=window.setInterval(()=>void load(),900000);
    const visible=()=>{if (!document.hidden) void load();};
    document.addEventListener("visibilitychange",visible);
    return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
  },[refresh]);
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">Official Market News</h2>
      <button className="rounded-md border border-border px-3 py-1 text-sm" disabled={loading} onClick={()=>setRefresh(n=>n+1)}>{loading?"Loading…":"Refresh news"}</button></div>
    <p className="text-xs text-muted-foreground">Federal Reserve monetary policy headlines · refreshes every 15 minutes while this page is open.</p>
    {error && <p role="alert" className="text-sm text-loss">{error}{items.length?" Showing previous headlines.":""}</p>}
    {checked && <p className="text-xs text-muted-foreground">Checked {new Date(checked).toLocaleString()}</p>}
    {!loading && !error && !items.length && <p className="text-sm">No headlines available.</p>}
    {items.slice(0,8).map(item=><div key={item.url} className="border-t border-border pt-2 text-sm">
      <a className="text-primary underline" href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
      <p className="text-xs text-muted-foreground">{item.source} · {new Date(item.publishedAt).toLocaleString()}</p>
    </div>)}
    <p className="text-xs text-muted-foreground">Headlines provide context. This feed does not cover all economic events or automatically mark news as clear.</p>
  </section>;
}
