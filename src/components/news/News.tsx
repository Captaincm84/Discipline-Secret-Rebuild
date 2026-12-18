import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, LoaderCircle, Newspaper, RefreshCw, Search } from "lucide-react";
import { cn } from "@/lib/utils";

type NewsItem = { url: string; title: string; domain: string; seendate: string; sourcecountry?: string };
const queryByCategory = { Forex: 'forex' } as const;
type Category = keyof typeof queryByCategory;
const timeRanges = { "24 hours": "1d", "7 days": "7d", "30 days": "30d" } as const;
type TimeRange = keyof typeof timeRanges;
function dateLabel(value: string) {
  const parsed = new Date(`${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}T${value.slice(9,11)}:${value.slice(11,13)}:${value.slice(13,15)}Z`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export function News() {
  const [category, setCategory] = useState<Category>("Forex");
  const [range, setRange] = useState<TimeRange>("7 days");
  const [source, setSource] = useState("");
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
        const response = await fetch(`/api/forex-news?range=${timeRanges[range]}`);
        if (!response.ok) throw new Error(`News service returned ${response.status}.`);
        const data = await response.json() as { articles?: NewsItem[]; feeds?: {url: string; xml: string}[]; source: string };
        const releases = (data.feeds || []).flatMap(feed => {
          const doc = new DOMParser().parseFromString(feed.xml, "text/xml");
          return Array.from(doc.querySelectorAll("item")).map(item => ({ title: item.querySelector("title")?.textContent || "", url: item.querySelector("link")?.textContent || "", domain: new URL(feed.url).hostname, seendate: "" , published: item.querySelector("pubDate")?.textContent || "" }));
        });
        if (active) { setSource(data.source); setItems((data.articles || releases.map(item => ({...item, seendate: item.published ? new Date(item.published).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "") : ""}))).filter((item) => item.title && item.url)); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Could not load market news."); }
      finally { if (active) setLoading(false); }
    };
    void load(); return () => { active = false; };
  }, [category, range, version]);
  const ordered = useMemo(() => items.filter((item) => `${item.title} ${item.domain}`.toLowerCase().includes(query.toLowerCase())), [items, query]);
  useEffect(() => setVisible(20), [category, range, query]);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><div className="flex items-center gap-2"><Newspaper className="size-5 text-info"/><h2 className="text-lg font-semibold">Forex News</h2></div><p className="mt-1 text-xs text-muted-foreground">Market headlines and economic releases {source && `· ${source}`}</p></div>
      <label className="relative w-full sm:w-56"><Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search news" aria-label="Search news" className="w-full rounded-md border border-input bg-background py-2 pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-primary"/></label>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="News market filter">{(Object.keys(queryByCategory) as Category[]).map((value) => <button key={value} role="tab" aria-selected={category === value} onClick={() => setCategory(value)} className={cn("rounded-md border px-3 py-1.5 text-xs font-medium", category === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-surface-alt")}>{value}</button>)}</div>
      <div className="flex items-center gap-2"><select aria-label="News time range" value={range} onChange={(event)=>setRange(event.target.value as TimeRange)} className="rounded-md border border-border bg-card px-2 py-1.5 text-xs">{Object.keys(timeRanges).map((value)=><option key={value}>{value}</option>)}</select><button onClick={()=>setVersion((value)=>value+1)} disabled={loading} aria-label="Refresh news" className="rounded-md border border-border p-2 hover:bg-surface-alt disabled:opacity-50"><RefreshCw className={cn("size-4",loading&&"animate-spin")}/></button><span className="text-[11px] text-muted-foreground">{ordered.length} stories</span></div>
    </div>
    {error && <p role="alert" className="rounded-md border border-loss/30 bg-loss/10 p-3 text-xs text-loss">{error} Try Refresh in a moment.</p>}
    <div className="space-y-2.5">{ordered.slice(0,visible).map((item) => <article key={item.url} className="min-w-0 rounded-lg border border-border bg-card p-3 sm:p-4"><div className="flex min-w-0 items-start gap-3"><div className="hidden size-10 shrink-0 items-center justify-center rounded-md border border-border bg-background sm:flex"><Newspaper className="size-5 text-info"/></div><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold leading-snug sm:text-[15px]"><a href={item.url} target="_blank" rel="noreferrer" className="hover:text-info">{item.title}</a></h3><div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><span>{item.domain || item.sourcecountry || "News source"}</span><span aria-hidden="true">·</span><time>{dateLabel(item.seendate)}</time></div></div><a href={item.url} target="_blank" rel="noreferrer" aria-label="Open story" className="mt-1"><ArrowUpRight className="size-4 shrink-0 text-muted-foreground"/></a></div></article>)}{loading && !items.length && <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border p-8 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Loading market headlines…</div>}{!loading && !error && ordered.length === 0 && <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No stories match this filter.</div>}</div>
    {visible < ordered.length && <button onClick={()=>setVisible((count)=>count+20)} className="w-full rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-alt">Load more ({ordered.length-visible} remaining)</button>}
    <p className="text-[11px] text-muted-foreground">When the headline provider is unavailable, official economic releases are shown. Release dates may extend beyond the selected range.</p>
  </div>;
}
