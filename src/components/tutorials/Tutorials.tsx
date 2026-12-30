import { usePageTab } from "@/lib/page-navigation";
import { AdminPostDelete, AdminSampleRestore } from "@/components/content/AdminPostControls";
import { useHiddenSamples } from "@/lib/cms";
import { PublishedContent } from "@/components/content/PublishedContent";
import { useTabSwipe } from "@/lib/tab-swipe";
import { useState } from "react";
import { Brain, CandlestickChart, ChartNoAxesCombined, CirclePlay, MonitorCog, Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

type Category = "Beginner" | "Strategy" | "Price Action" | "Risk & Psychology" | "Tools & Setup";
type Tutorial = { title: string; category: Category; duration: string; accent: string; short: string; icon: typeof CandlestickChart };
const categories: ("All Tutorials" | Category)[] = ["All Tutorials", "Beginner", "Strategy", "Price Action", "Risk & Psychology", "Tools & Setup"];
const tutorials: Tutorial[] = [
  { title: "Trading Basics for Beginners", category: "Beginner", duration: "12:34", accent: "#22d3ee", short: "TRADING BASICS", icon: CandlestickChart },
  { title: "Pullback Entry Strategy (A to Z)", category: "Strategy", duration: "18:20", accent: "#60a5fa", short: "PULLBACK ENTRY", icon: ChartNoAxesCombined },
  { title: "FVG — Full Concept & Trading", category: "Price Action", duration: "14:56", accent: "#c084fc", short: "FVG EXPLAINED", icon: ChartNoAxesCombined },
  { title: "Trading Psychology & Discipline", category: "Risk & Psychology", duration: "16:08", accent: "#fbbf24", short: "TRADING PSYCHOLOGY", icon: Brain },
  { title: "TradingView — Complete Setup", category: "Tools & Setup", duration: "10:15", accent: "#38bdf8", short: "TRADINGVIEW SETUP", icon: MonitorCog },
  { title: "Breakout Strategy — With Examples", category: "Strategy", duration: "15:40", accent: "#34d399", short: "BREAKOUT STRATEGY", icon: ChartNoAxesCombined },
  { title: "Risk Management — Full Guide", category: "Risk & Psychology", duration: "13:27", accent: "#22d3ee", short: "RISK MANAGEMENT", icon: ShieldCheck },
  { title: "Support & Resistance — Mastery", category: "Price Action", duration: "17:09", accent: "#c084fc", short: "SUPPORT & RESISTANCE", icon: ChartNoAxesCombined },
  { title: "Candlestick Patterns — Full Guide", category: "Beginner", duration: "16:22", accent: "#34d399", short: "CANDLESTICK PATTERNS", icon: CandlestickChart },
  { title: "MT5 — Integration & Setup", category: "Tools & Setup", duration: "11:36", accent: "#fbbf24", short: "MT5 INTEGRATION", icon: MonitorCog },
  { title: "Range Trading — Complete Guide", category: "Strategy", duration: "14:28", accent: "#38bdf8", short: "RANGE TRADING", icon: ChartNoAxesCombined },
  { title: "Trend Following Strategy", category: "Strategy", duration: "15:11", accent: "#22d3ee", short: "TREND FOLLOWING", icon: ChartNoAxesCombined },
];
const filterClass: Record<Category, string> = { Beginner: "text-profit", Strategy: "text-info", "Price Action": "text-chart-2", "Risk & Psychology": "text-warning", "Tools & Setup": "text-chart-3" };

function Thumbnail({ item, index }: { item: Tutorial; index: number }) {
  const Icon = item.icon;
  const values = [30, 44, 37, 52, 41, 61, 55, 68, 58, 78, 66, 86, 73, 92];
  return <div className="relative aspect-[16/10] overflow-hidden bg-[#081629]" style={{ backgroundImage: `radial-gradient(ellipse at 83% 30%, ${item.accent}28, transparent 43%), linear-gradient(145deg, #071426, #0b1d34 58%, #071020)` }}>
    <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "linear-gradient(#64748b30 1px, transparent 1px), linear-gradient(90deg, #64748b30 1px, transparent 1px)", backgroundSize: "20px 20px" }}/>
    <svg aria-hidden="true" viewBox="0 0 260 120" className="absolute inset-x-0 bottom-0 h-[74%] w-full opacity-80" preserveAspectRatio="none"><defs><linearGradient id={`chart-fill-${index}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={item.accent} stopOpacity=".35"/><stop offset="100%" stopColor={item.accent} stopOpacity="0"/></linearGradient></defs><polygon points={`0,100 ${values.map((v, i) => `${i * 20},${115 - v}`).join(" ")} 260,120`} fill={`url(#chart-fill-${index})`}/><polyline points={values.map((v, i) => `${i * 20},${115 - v}`).join(" ")} fill="none" stroke={item.accent} strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>{values.map((v, i) => <g key={i} opacity={i % 2 ? .5 : .8}><line x1={i * 19} x2={i * 19} y1={105 - v} y2={Math.min(118, 118 - v + 23)} stroke={i % 3 ? "#34d399" : "#fb7185"} strokeWidth="1"/><rect x={i * 19 - 2} y={108 - v} width="4" height="11" rx=".5" fill={i % 3 ? "#34d399" : "#fb7185"}/></g>)}</svg>
    <div className="absolute left-2 top-2 rounded-full border px-2 py-0.5 text-[9px] font-semibold" style={{ borderColor: `${item.accent}70`, background: `${item.accent}20`, color: item.accent }}>{item.category}</div><Icon className="absolute right-12 top-2 size-4" style={{ color: `${item.accent}bb` }}/>
    <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-1"><span className="max-w-[78%] text-[12px] font-extrabold leading-tight tracking-tight text-white drop-shadow-lg sm:text-sm">{item.short}</span><span className="rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-white">{item.duration}</span></div>
    <span className="absolute bottom-2 left-1/2 flex size-7 -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-primary text-primary-foreground shadow-lg"><CirclePlay className="size-4"/></span>
  </div>;
}

export function Tutorials() {
  const {hidden}=useHiddenSamples("Tutorials");
  const available=tutorials.filter(item=>!hidden.has(item.title));
  const [category, setCategory] = usePageTab<(typeof categories)[number]>("Tutorials",categories,"All Tutorials");
  const [search, setSearch] = useState("");
  const results = available.filter((tutorial) => (category === "All Tutorials" || tutorial.category === category) && tutorial.title.toLowerCase().includes(search.trim().toLowerCase()));
  const swipe=useTabSwipe(categories,category,setCategory);
  return <div {...swipe} className="tab-swipe-page mx-auto w-full max-w-7xl space-y-4">
    <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2"><div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground"><ChartNoAxesCombined className="size-4 text-info"/><span><b className="text-foreground">{available.length}</b> sample tutorials</span></div></div>
    <div className="mobile-tab-group mobile-tab-six flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Tutorial categories">{categories.map((name) => { const count = name === "All Tutorials" ? available.length : available.filter((tutorial) => tutorial.category === name).length; return <button key={name} role="tab" aria-selected={category === name} onClick={() => setCategory(name)} className={cn("shrink-0 rounded-md border px-2.5 py-1.5 text-[11px] font-medium sm:px-3 sm:text-xs", category === name ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:bg-surface-alt")}>{name} <span className="opacity-70">({count})</span></button>; })}</div>
    <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><input aria-label="Search tutorials by title" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tutorials by title…" className="w-full rounded-md border border-input bg-card py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-1 focus:ring-primary"/></div>
    <AdminSampleRestore page="Tutorials" count={hidden.size}/>
    <PublishedContent page="Tutorials" search={search} category={category==="All Tutorials"?"":category}/>
    <div className="flex items-center justify-between text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><SlidersHorizontal className="size-3.5"/>{results.length} tutorials</span><span>Sample tutorials</span></div>
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-4">{results.map((tutorial) => <article key={tutorial.title} className="relative min-w-0 overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/50"><Thumbnail item={tutorial} index={tutorials.indexOf(tutorial)}/><div className="px-2.5 pb-2.5 pt-3 sm:px-3"><h3 className="line-clamp-2 min-h-9 text-xs font-semibold leading-snug sm:text-sm">{tutorial.title}</h3><p className={cn("mt-1 text-[10px] font-medium sm:text-[11px]", filterClass[tutorial.category])}>{tutorial.category}</p><AdminPostDelete page="Tutorials" title={tutorial.title} sampleKey={tutorial.title}/></div></article>)}{results.length === 0 && <div className="col-span-full rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No tutorials match this search and category.</div>}</div>
    <PublishedContent page="Tutorials" search={search} category={category==="All Tutorials"?"":category} position="end"/>
  </div>;
}
