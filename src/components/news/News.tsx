import { useTabSwipe } from "@/lib/tab-swipe";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, LoaderCircle, Newspaper, RefreshCw, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { NewsMarketWidget } from "@/components/tradingview/MarketOverview";

type NewsItem = { url: string; title: string; domain: string; seendate: string; sourcecountry?: string };
type Priority = "High" | "Medium" | "Low";
function storyMeta(title: string): { priority: Priority; category: string } {
  if (/rate decision|interest rate|fomc|central bank|inflation|payroll|cpi/i.test(title)) return { priority: "High", category: "Central Banks & Economy" };
  if (/forex|currency|dollar|euro|yen|exchange rate/i.test(title)) return { priority: "Medium", category: "Forex" };
  return { priority: "Low", category: "Economic Releases" };
}
const queryByCategory = { Forex: 'forex' } as const;
type Category = keyof typeof queryByCategory;
const timeRanges = { "24 hours": "1d", "7 days": "7d", "30 days": "30d" } as const;
type TimeRange = keyof typeof timeRanges;
function dateLabel(value: string) {
  const parsed = new Date(`${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}T${value.slice(9,11)}:${value.slice(11,13)}:${value.slice(13,15)}Z`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

async function fetchNews(range: string, signal?: AbortSignal) {
  const response = await fetch(`/api/forex-news?range=${range}`, {signal});
  if (!response.ok) throw Error("News service unavailable.");
  const data = await response.json() as { articles?: NewsItem[]; feeds?: {url: string; xml: string}[]; source: string };
  const releases = (data.feeds || []).flatMap(feed => {
    const doc = new DOMParser().parseFromString(feed.xml, "text/xml");
    return Array.from(doc.querySelectorAll("item")).map(item => {
      const published = item.querySelector("pubDate")?.textContent || "";
      return {title:item.querySelector("title")?.textContent || "",url:item.querySelector("link")?.textContent || "",domain:new URL(feed.url).hostname,seendate: Number.isFinite(Date.parse(published)) ? new Date(published).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"") : ""};
    });
  });
  const items = (data.articles || releases).filter(item => item.title && /^https?:\/\//i.test(item.url)).sort((a,b)=>b.seendate.localeCompare(a.seendate)).slice(0,10);
  return {items, source:data.source};
}

export function LatestNews() {
  const [data,setData] = useState<{items: NewsItem[]; source: string} | null>(null);
  const [error,setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    const load = async () => {
      if (busy) return; busy = true;
      try { const result = await fetchNews("7d",controller.signal); if(!controller.signal.aborted){setData(result);setError(false);} }
      catch {if(!controller.signal.aborted)setError(true);}
      finally {busy=false;}
    };
    void load(); const interval=window.setInterval(()=>void load(),300000);
    return ()=>{controller.abort();window.clearInterval(interval);};
  },[]);
  if (!data && !error) return <p role="status" className="py-4 text-xs text-muted-foreground">Loading market news…</p>;
  return <div className="mt-2"><p className="text-[11px] text-muted-foreground">{data?.source}{error && " · News refresh unavailable"}</p><ul className="divide-y divide-border">{data?.items.slice(0,4).map(item=><li key={item.url} className="py-2"><a href={item.url} target="_blank" rel="noreferrer" className="text-sm font-medium hover:text-info">{item.title}</a><p className="mt-1 text-xs text-muted-foreground">{item.domain}{item.seendate && ` · ${dateLabel(item.seendate)}`}</p></li>)}</ul>{!data?.items.length&&<p className="py-4 text-xs text-muted-foreground">{error?"Market news temporarily unavailable.":"No current stories available."}</p>}</div>;
}

function ForexNews({ topStories = false }: { topStories?: boolean }) {
  const [category, setCategory] = useState<Category>("Forex");
  const [range, setRange] = useState<TimeRange>("7 days");
  const [source, setSource] = useState("");
  const [priority, setPriority] = useState<"All News" | Priority>("All News");
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(20);
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true); setError("");
      try {
        const data = await fetchNews(timeRanges[range]);
        if (active) { setSource(data.source); setItems(data.items); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Could not load market news."); }
      finally { if (active) setLoading(false); }
    };
    void load(); return () => { active = false; };
  }, [category, range, version]);
  const ordered = useMemo(() => {
    const filtered = items.filter((item) => `${item.title} ${item.domain}`.toLowerCase().includes(query.toLowerCase()) && (priority === "All News" || storyMeta(item.title).priority === priority));
    const rank = { High: 0, Medium: 1, Low: 2 };
    return topStories ? [...filtered].sort((a,b) => rank[storyMeta(a.title).priority] - rank[storyMeta(b.title).priority]) : filtered;
  }, [items, query, priority, topStories]);
  useEffect(() => setVisible(20), [category, range, query, priority]);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><div className="flex items-center gap-2"><Newspaper className="size-5 text-info"/><h2 className="text-lg font-semibold">{topStories ? "Top Stories" : "Forex News"}</h2></div></div>
      <label className="relative w-full sm:w-56"><Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search news" aria-label="Search news" className="w-full rounded-md border border-input bg-background py-2 pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-primary"/></label>
    </div>
    <div className="news-filters flex flex-wrap items-center justify-between gap-2">
      <div className="news-priority-row flex items-center gap-2"><button onClick={()=>setPriority("All News")} className={cn("shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium",priority==="All News"?"border-primary bg-primary text-primary-foreground":"border-border text-muted-foreground")}>All News</button><div className="flex items-center gap-2">{(["High", "Medium", "Low"] as const).map(value => <button key={value} onClick={() => setPriority(value)} className={cn("rounded-md border px-3 py-1.5 text-xs font-medium", priority === value ? "border-primary bg-primary text-primary-foreground" : value === "High" ? "border-loss/50 text-loss" : value === "Medium" ? "border-warning/50 text-warning" : value === "Low" ? "border-profit/50 text-profit" : "border-border text-muted-foreground")}>{value}</button>)}</div></div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="News market filter">{(Object.keys(queryByCategory) as Category[]).map((value) => <button key={value} role="tab" aria-selected={category === value} onClick={() => setCategory(value)} className={cn("rounded-md border px-3 py-1.5 text-xs font-medium", category === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-surface-alt")}>{value}</button>)}</div>
      <div className="news-range-controls flex items-center gap-2"><span className="whitespace-nowrap text-[11px] text-muted-foreground">{ordered.length} stories</span><select aria-label="News time range" value={range} onChange={(event)=>setRange(event.target.value as TimeRange)} className="rounded-md border border-border bg-card px-2 py-1.5 text-xs">{Object.keys(timeRanges).map((value)=><option key={value}>{value}</option>)}</select><button onClick={()=>setVersion((value)=>value+1)} disabled={loading} aria-label="Refresh news" className="rounded-md border border-border p-2 hover:bg-surface-alt disabled:opacity-50"><RefreshCw className={cn("size-4",loading&&"animate-spin")}/></button></div>
    </div>
    {error && <p role="alert" className="rounded-md border border-loss/30 bg-loss/10 p-3 text-xs text-loss">{error} Try Refresh in a moment.</p>}
    <div className="space-y-2.5">
      {ordered.slice(0,visible).map(item => {
        const meta = storyMeta(item.title);
        const tone = meta.priority === "High" ? "text-loss border-loss/40" : meta.priority === "Medium" ? "text-warning border-warning/40" : "text-profit border-profit/40";
        return <article key={item.url} className={cn("rounded-lg border border-border border-l-[3px] bg-card p-4", meta.priority === "High" ? "border-l-loss" : meta.priority === "Medium" ? "border-l-warning" : "border-l-profit")}>
          <div className="flex items-start gap-3"><div className="hidden size-10 shrink-0 items-center justify-center rounded-md border border-border bg-background sm:flex"><Newspaper className="size-5 text-info"/></div>
          <div className="min-w-0 flex-1"><div className="mb-2 flex flex-wrap gap-1.5 text-[10px]"><span className={cn("rounded-full border px-2 py-0.5 font-semibold",tone)}>{meta.priority} priority</span><span className="rounded-full border border-border bg-background px-2 py-0.5 text-muted-foreground">{meta.category}</span><span className="rounded-full border border-info/30 bg-info/10 px-2 py-0.5 text-info">{source}</span></div>
          <h3 className="text-sm font-semibold"><a href={item.url} target="_blank" rel="noreferrer" className="hover:text-info">{item.title}</a></h3>
          <p className="mt-2 text-[11px] text-muted-foreground">{item.domain} · {dateLabel(item.seendate)}</p></div><a href={item.url} target="_blank" rel="noreferrer" aria-label="Open story"><ArrowUpRight className="size-4 text-muted-foreground"/></a></div>
        </article>;
      })}
      {loading && <div className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Loading headlines…</div>}
      {!loading && !error && !ordered.length && <p className="p-8 text-center text-sm text-muted-foreground">No stories match this filter.</p>}
    </div>
    <p className="text-[11px] text-muted-foreground">When the headline provider is unavailable, official economic releases are shown. Release dates may extend beyond the selected range.</p>
  </div>;
}

export function News() {
  const tabs = ["Forex News", "Top Stories", "Economic Calendar"] as const;
  const [selected, setSelected] = useState<typeof tabs[number]>("Forex News");
  const swipe=useTabSwipe(tabs,selected,setSelected);
  return <section className="tab-swipe-page min-w-0 space-y-4 lg:mx-[10%]">
    <div role="tablist" aria-label="News sections" className="mobile-tab-group swipe-tabs rounded-md border border-border bg-card">
      {tabs.map(tab => <button key={tab} role="tab" aria-selected={selected === tab} onClick={() => setSelected(tab)} className={cn("shrink-0 border-b-2 px-4 py-3 text-sm font-medium", selected === tab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{tab}</button>)}
    </div>
    <div {...swipe} className="news-tab-panel" role="tabpanel" aria-label={selected}>
      {selected === "Forex News" ? <ForexNews /> : selected === "Top Stories" ? <ForexNews topStories /> : <div className="overflow-hidden rounded-lg border border-border"><NewsMarketWidget kind="calendar" /></div>}
    </div>
  </section>;
}
