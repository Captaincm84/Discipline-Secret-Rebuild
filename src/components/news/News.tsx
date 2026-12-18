import { useMemo, useState } from "react";
import { ArrowUpRight, Building2, ChartNoAxesCombined, Globe2, Newspaper, Search } from "lucide-react";
import { cn } from "@/lib/utils";

type Priority = "High" | "Medium" | "Low";
type NewsItem = { id: number; headline: string; summary: string; category: string; time: string; priority: Priority; source: string; icon: typeof Globe2 };
const items: NewsItem[] = [
  { id: 1, headline: "Fed signals cautious approach on interest rates", summary: "Markets react to policymakers’ latest comments as traders reassess rate expectations.", category: "Central Banks", time: "2h ago", priority: "High", source: "Market Desk", icon: Building2 },
  { id: 2, headline: "Oil climbs as supply outlook tightens", summary: "Crude futures edge higher amid renewed focus on global supply conditions.", category: "Commodities", time: "2h ago", priority: "High", source: "Global Markets", icon: Globe2 },
  { id: 3, headline: "Markets end higher for a third straight session", summary: "Major indexes close in positive territory as risk appetite improves.", category: "Markets", time: "3h ago", priority: "Medium", source: "Market Desk", icon: ChartNoAxesCombined },
  { id: 4, headline: "Technology stocks lead the day’s advance", summary: "Large-cap technology shares outperform the broader market.", category: "Equities", time: "4h ago", priority: "Low", source: "Market Desk", icon: Newspaper },
];
const rank: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };
const tone: Record<Priority, string> = { High: "border-l-loss", Medium: "border-l-warning", Low: "border-l-profit" };
const badge: Record<Priority, string> = { High: "bg-loss/15 text-loss", Medium: "bg-warning/15 text-warning", Low: "bg-profit/15 text-profit" };

export function News() {
  const [filter, setFilter] = useState<"All News" | Priority>("All News");
  const [query, setQuery] = useState("");
  const ordered = useMemo(() => items.filter((item) => (filter === "All News" || item.priority === filter) && `${item.headline} ${item.category}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => rank[a.priority] - rank[b.priority] || a.id - b.id), [filter, query]);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><div className="flex items-center gap-2"><Newspaper className="size-5 text-info"/><h2 className="text-lg font-semibold">Market News</h2></div><p className="mt-1 text-xs text-muted-foreground">A quick view of market-moving stories.</p></div>
      <label className="relative w-full sm:w-56"><Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search news" aria-label="Search news" className="w-full rounded-md border border-input bg-background py-2 pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-primary"/></label>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="News priority filter">{(["All News", "High", "Medium", "Low"] as const).map((value) => <button key={value} role="tab" aria-selected={filter === value} onClick={() => setFilter(value)} className={cn("rounded-md border px-3 py-1.5 text-xs font-medium transition-colors", value === "All News" ? (filter === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-surface-alt") : filter === value ? value === "High" ? "border-loss bg-loss text-white" : value === "Medium" ? "border-warning bg-warning text-background" : "border-profit bg-profit text-white" : value === "High" ? "border-loss/60 bg-loss/10 text-loss hover:bg-loss/20" : value === "Medium" ? "border-warning/60 bg-warning/10 text-warning hover:bg-warning/20" : "border-profit/60 bg-profit/10 text-profit hover:bg-profit/20")}>{value}</button>)}</div>
      <span className="text-[11px] text-muted-foreground">{ordered.length} stories</span>
    </div>
    <div className="space-y-2.5">{ordered.map((item) => { const Icon = item.icon; return <article key={item.id} className={cn("min-w-0 rounded-lg border border-border border-l-[3px] bg-card p-3 sm:p-4", tone[item.priority])}>
      <div className="flex min-w-0 items-start gap-3"><div className="hidden size-10 shrink-0 items-center justify-center rounded-md border border-border bg-background sm:flex"><Icon className="size-5 text-info"/></div>
        <div className="min-w-0 flex-1"><div className="mb-1.5 flex flex-wrap items-center gap-1.5"><span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", badge[item.priority])}>{item.priority} priority</span><span className="rounded-full border border-border bg-background px-2 py-0.5 text-[10px] text-muted-foreground">{item.category}</span><span className="rounded-full border border-info/30 bg-info/10 px-2 py-0.5 text-[10px] font-medium text-info">Sample data</span></div>
          <h3 className="text-sm font-semibold leading-snug sm:text-[15px]">{item.headline}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.summary}</p><div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><span>{item.source}</span><span aria-hidden="true">·</span><time>{item.time}</time></div>
        </div><ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>
      </div>
    </article>; })}{ordered.length === 0 && <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No stories match this filter.</div>}</div>
    <p className="text-[11px] text-muted-foreground">Sample data for layout preview. Live news feed will be connected in a later step.</p>
  </div>;
}
