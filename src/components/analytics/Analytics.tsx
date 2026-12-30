import { usePageTab } from "@/lib/page-navigation";
import {useDemo,demoDate} from "@/lib/demo";
import { useTabSwipe } from "@/lib/tab-swipe";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowLeft, ArrowRight, CalendarDays, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAccess } from "@/components/access/AccessContext";
import { LockedFeature } from "@/components/access/LockedFeature";
import { localDateKey, type JournalTrade } from "@/lib/journal-store";
import { getJournalDayKey, useJournalReport } from "@/lib/journal-report";
import { requestJournalDate } from "@/lib/journal-navigation";

type TabName = "Performance Summary" | "Visual Analytics" | "Trades Breakdown";
const tabs: TabName[] = ["Performance Summary", "Visual Analytics", "Trades Breakdown"];
const money = (value: number) => (value < 0 ? "−" : value > 0 ? "+" : "") + "₹" + Math.abs(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monthLabel = (month: Date) => month.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const moveMonth = (month: Date, amount: number) => new Date(month.getFullYear(), month.getMonth() + amount, 1);

function HeatmapScroller({ children }: { children: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(0);
  return <>
    <div ref={scroller} className="overflow-x-auto" onScroll={event => {
      const element = event.currentTarget;
      const distance = element.scrollWidth - element.clientWidth;
      setPosition(distance > 0 ? element.scrollLeft / distance * 100 : 0);
    }}>{children}</div>
    <label className="mt-2 flex items-center gap-2 text-[10px] text-muted-foreground sm:hidden">
      <span>Scroll months</span>
      <input aria-label="Scroll heatmap horizontally" type="range" min="0" max="100" value={position} className="h-4 min-w-0 flex-1 accent-info" onChange={event => {
        const value = Number(event.target.value);
        setPosition(value);
        if (scroller.current) scroller.current.scrollLeft = (scroller.current.scrollWidth - scroller.current.clientWidth) * value / 100;
      }} />
    </label>
  </>;
}

function Panel({ title, children, className, badge }: { title: string; children: React.ReactNode; className?: string; badge?: React.ReactNode }) {
  return <section className={cn("min-w-0 rounded-lg border border-border bg-card p-3 sm:p-4", className)}><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold sm:text-base">{title}</h3>{badge}</div>{children}</section>;
}
function Metric({ label, value, tone = "" }: { label: string; value: React.ReactNode; tone?: string }) {
  return <div className="min-w-0 rounded-lg border border-border bg-card p-3"><p className="truncate text-xs text-muted-foreground">{label}</p><p className={cn("mt-1 truncate text-lg font-semibold tabular-nums sm:text-xl", tone === "loss" ? "text-loss" : tone === "profit" ? "text-profit" : "")}>{value}</p></div>;
}
type SummaryItemData = { label: string; value: React.ReactNode; tone?: "profit" | "loss"; detail?: React.ReactNode };
function SummaryGroup({ title, description, accent, border, items }: { title: string; description: string; accent: string; border: string; items: SummaryItemData[] }) {
  return <section className={cn("grid min-w-0 gap-3 rounded-lg border bg-background/40 p-3 sm:p-4 lg:grid-cols-[176px_minmax(0,1fr)]", border)}>
    <div className="flex flex-col justify-center lg:border-r lg:border-border lg:pr-4"><h3 className={cn("text-sm font-semibold sm:text-base", accent)}>{title}</h3><p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{description}</p></div>
    <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">{items.map((item) => <div key={item.label} className="min-w-0 rounded-md border border-border bg-card px-2.5 py-2.5 sm:px-3">
      <p className="truncate text-[10px] text-muted-foreground sm:text-xs">{item.label}</p><p className={cn("mt-1 truncate text-sm font-semibold tabular-nums sm:text-lg", item.tone === "profit" ? "text-profit" : item.tone === "loss" ? "text-loss" : "text-foreground")}>{item.value}</p>{item.detail && <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{item.detail}</p>}
    </div>)}</div>
  </section>;
}
function MonthNav({ value, onChange }: { value: Date; onChange: (next: Date) => void }) {
  return <div className="flex items-center gap-1.5"><button aria-label="Previous month" onClick={() => onChange(moveMonth(value, -1))} className="rounded-md border border-border bg-background p-1.5 hover:bg-surface-alt"><ArrowLeft className="size-4" /></button><label className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs sm:text-sm"><CalendarDays className="size-4 text-info" /><input aria-label="Analytics month" type="month" className="min-w-0 bg-transparent" value={`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,"0")}`} onChange={event=>{const [year,month]=event.target.value.split("-").map(Number); if(year && month>=1 && month<=12) onChange(new Date(year,month-1,1));}} /></label><button aria-label="Next month" onClick={() => onChange(moveMonth(value, 1))} className="rounded-md border border-border bg-background p-1.5 hover:bg-surface-alt"><ArrowRight className="size-4" /></button></div>;
}

function YearNav({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  return <div className="flex items-center gap-1.5">
    <button aria-label="Previous heatmap year" onClick={()=>onChange(Math.max(1900,year-1))} className="rounded border border-border px-2 py-1 text-xs">‹</button>
    <input key={year} aria-label="Heatmap year" type="number" min="1900" max="2100" defaultValue={year}
      onBlur={event=>{const value=Number(event.currentTarget.value); if(Number.isInteger(value)&&value>=1900&&value<=2100) onChange(value); else event.currentTarget.value=String(year);}}
      onKeyDown={event=>{if(event.key==="Enter") event.currentTarget.blur();}}
      className="w-16 rounded border border-border bg-background px-1 py-1 text-center text-xs" />
    <button aria-label="Next heatmap year" onClick={()=>onChange(Math.min(2100,year+1))} className="rounded border border-border px-2 py-1 text-xs">›</button>
  </div>;
}
type GroupRow = { label: string; trades: number; grossProfit: number; grossLoss: number; net: number; winRate: number };
function groupTrades(rows: Array<{ date: string; trade: JournalTrade }>, getLabel: (row: JournalTrade, date: string) => string): GroupRow[] {
  const groups = new Map<string, JournalTrade[]>();
  rows.forEach(({ date, trade }) => { const label = getLabel(trade, date).trim() || "Not specified"; groups.set(label, [...(groups.get(label) || []), trade]); });
  return [...groups.entries()].map(([label, trades]) => {
    const wins = trades.filter((trade) => Number(trade.profit) > 0);
    return { label, trades: trades.length, grossProfit: wins.reduce((sum, trade) => sum + Number(trade.profit), 0), grossLoss: trades.reduce((sum, trade) => sum + Math.abs(Math.min(Number(trade.profit) || 0, 0)), 0), net: trades.reduce((sum, trade) => sum + (Number(trade.profit) || 0), 0), winRate: trades.length ? wins.length / trades.length * 100 : 0 };
  }).sort((a, b) => b.trades - a.trades || a.label.localeCompare(b.label));
}
function BreakdownTable({ title, rows }: { title: string; rows: GroupRow[] }) {
  return <Panel title={title}><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-xs"><thead><tr className="border-b border-border text-muted-foreground"><th className="py-2 text-left font-medium">Group</th><th className="py-2 text-right font-medium">Trades</th><th className="py-2 text-right font-medium">Gross Profit</th><th className="py-2 text-right font-medium">Gross Loss</th><th className="py-2 text-right font-medium">Net P&amp;L</th><th className="py-2 text-right font-medium">Win Rate</th></tr></thead><tbody>{rows.map((row) => <tr key={row.label} className="border-b border-border last:border-0"><td className="py-2.5 font-medium">{row.label}</td><td className="py-2.5 text-right">{row.trades}</td><td className="py-2.5 text-right text-profit">{money(row.grossProfit)}</td><td className="py-2.5 text-right text-loss">{money(row.grossLoss)}</td><td className={cn("py-2.5 text-right font-semibold", row.net < 0 ? "text-loss" : "text-profit")}>{money(row.net)}</td><td className="py-2.5 text-right">{row.winRate.toFixed(1)}%</td></tr>)}</tbody></table>{rows.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">No journal trades for this month.</p>}</div></Panel>;
}
function AnalyticsBarTable({ title, first, rows }: { title: string; first: string; rows: GroupRow[] }) {
  const max = Math.max(1, ...rows.map((row) => row.trades));
  return <Panel title={title}><div className="overflow-x-auto"><table className="w-full min-w-[350px] text-xs"><thead><tr className="text-[10px] text-muted-foreground"><th className="pb-2 text-left">{first}</th><th className="pb-2 text-right">Trades</th><th className="pb-2 text-right">Net P&amp;L</th><th className="pb-2 text-right">Win %</th></tr></thead><tbody>{rows.map((row) => <tr key={row.label} className="border-t border-border"><td className="relative overflow-hidden py-2"><span aria-hidden="true" className={cn("absolute inset-y-0 left-0 opacity-25", row.net >= 0 ? "bg-profit" : "bg-loss")} style={{ width: `${Math.max(8, row.trades / max * 100)}%` }}/><span className="relative pl-2">{row.label}</span></td><td className="text-right">{row.trades}</td><td className={cn("text-right font-semibold", row.net < 0 ? "text-loss" : "text-profit")}>{money(row.net)}</td><td className="text-right">{row.winRate.toFixed(0)}%</td></tr>)}</tbody></table>{!rows.length && <p className="py-5 text-center text-xs text-muted-foreground">No journal trades for this month.</p>}</div></Panel>;
}

export function Analytics({ onMembership, onOpenJournal }: { onMembership?: () => void; onOpenJournal?: () => void }) {
  const {demo}=useDemo();
  const report = useJournalReport();
  const [active, setActive] = usePageTab<TabName>("Analytics",tabs,"Performance Summary");
  const [month, setMonth] = useState(() => {
    const sample = report.entries.find(entry => entry.isSample);
    const date = demo?new Date(demoDate()+"T12:00:00"):sample && report.entries.every(entry => entry.isSample) ? new Date(sample.date + "T12:00:00") : new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const [heatYear, setHeatYear] = useState(() => month.getFullYear());
  const [sessionPage, setSessionPage] = useState(0);
  const [locked, setLocked] = useState<TabName | null>(null);
  const [lockedExport, setLockedExport] = useState(false);
  const { isAdmin, plan, isAccessReady } = useAccess();
  useEffect(()=>{if(isAccessReady&&!isAdmin&&plan==="Free"&&active!=="Performance Summary"){setLocked(active);setActive("Performance Summary");}},[active,isAdmin,plan,isAccessReady,setActive]);
  const selectedMonthPrefix = month.getFullYear() + "-" + String(month.getMonth() + 1).padStart(2, "0") + "-";
  const allRows = useMemo(() => report.entries.filter(row => row.date.startsWith(selectedMonthPrefix)), [report.entries, selectedMonthPrefix]);
  const allDays = useMemo(() => {
    const grouped = new Map<string, JournalTrade[]>();
    allRows.forEach(({date, trade}) => grouped.set(date, [...(grouped.get(date) || []), trade]));
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => [date, { rows }] as const);
  }, [allRows]);
  const firstOfMonth = month.getFullYear() + "-" + String(month.getMonth() + 1).padStart(2, "0") + "-01";
  const lastOfMonth = localDateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  const monthRows = allRows.filter((row) => row.date >= firstOfMonth && row.date <= lastOfMonth);
  const todayRows = allRows.filter((row) => row.date === (demo?demoDate():getJournalDayKey(new Date(), report.resetTime)));
  const winners = allRows.filter(({ trade }) => Number(trade.profit) > 0);
  const losers = allRows.filter(({ trade }) => Number(trade.profit) < 0);
  const grossProfit = winners.reduce((sum, row) => sum + Number(row.trade.profit), 0);
  const grossLoss = losers.reduce((sum, row) => sum + Math.abs(Number(row.trade.profit)), 0);
  const netPnl = grossProfit - grossLoss;
  const todayPnl = todayRows.reduce((sum, row) => sum + (Number(row.trade.profit) || 0), 0);
  const initialBalance = report.initialBalance;
  const balanceCurrency=report.source==="mt5"?(report.currency||"USD"):"USD";
  const currentBalance = report.source === "mt5" ? report.currentBalance : initialBalance === null ? null : initialBalance + report.entries.filter(row=>row.date<=lastOfMonth).reduce((sum,row)=>sum+(Number(row.trade.profit)||0),0);
  const accountMoney = (value: number | null) => value === null ? "-" : value.toLocaleString("en-IN", {minimumFractionDigits:2,maximumFractionDigits:2});
  const dailyPerformance = allDays.map(([date, day]) => ({ date, pnl: day.rows.reduce((sum, trade) => sum + (Number(trade.profit) || 0), 0), trades: day.rows.length }));
  const bestDay = dailyPerformance.length ? dailyPerformance.reduce((best, row) => row.pnl > best.pnl ? row : best) : null;
  const worstDay = dailyPerformance.length ? dailyPerformance.reduce((worst, row) => row.pnl < worst.pnl ? row : worst) : null;
  let equityPeak = initialBalance ?? 0, riskEquity = equityPeak, maxDrawdown = 0;
  dailyPerformance.forEach((row) => { riskEquity += row.pnl; equityPeak = Math.max(equityPeak, riskEquity); maxDrawdown = Math.max(maxDrawdown, equityPeak - riskEquity); });
  const greenDays = dailyPerformance.filter((row) => row.pnl > 0).length;
  const redDays = dailyPerformance.filter((row) => row.pnl < 0).length;
  const monthWins = monthRows.filter(({ trade }) => Number(trade.profit) > 0).length;
  const monthLosses = monthRows.filter(({ trade }) => Number(trade.profit) < 0).length;
  const monthGrossProfit = monthRows.reduce((sum, { trade }) => sum + Math.max(Number(trade.profit) || 0, 0), 0);
  const monthGrossLoss = monthRows.reduce((sum, { trade }) => sum + Math.abs(Math.min(Number(trade.profit) || 0, 0)), 0);
  const symbolGroups = groupTrades(monthRows, (trade) => trade.symbol || "Not specified");
  const sideGroups = groupTrades(monthRows, (trade) => trade.side);
  const sessionGroups = groupTrades(monthRows, (trade) => trade.session || "Not specified");
  const exitGroups = groupTrades(monthRows, (trade) => trade.exit || "Not specified");
  const reasonGroups = groupTrades(monthRows, (trade) => trade.reason || "Not specified");
  const dailyRows = allDays.filter(([date]) => date >= firstOfMonth && date <= lastOfMonth).map(([date, day]) => ({ date, pnl: day.rows.reduce((sum, trade) => sum + (Number(trade.profit) || 0), 0), trades: day.rows.length }));
  let runningEquity = (initialBalance ?? 0) + report.entries.filter((row) => row.date < firstOfMonth).reduce((sum, row) => sum + (Number(row.trade.profit) || 0), 0);
  const equity = dailyRows.map((row) => { runningEquity += row.pnl; return { date: new Date(row.date + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }), equity: runningEquity }; });
  const calendarDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const calendarOffset = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const pnlByDate = new Map(dailyRows.map((row) => [Number(row.date.slice(-2)), row.pnl]));
  const filledTrades = allRows.filter(({ trade }) => Number.isFinite(Number(trade.profit)));
  const bestTrade = filledTrades.length ? filledTrades.reduce((best, row) => row.trade.profit > best.trade.profit ? row : best) : null;
  const worstTrade = filledTrades.length ? filledTrades.reduce((worst, row) => row.trade.profit < worst.trade.profit ? row : worst) : null;
  const weekdayGroups = groupTrades(monthRows, (_trade, date) => new Date(date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }));
  const hourGroups = groupTrades(monthRows, (trade) => {
    const match = trade.time.match(/^(\d{1,2})(?::\d{2})?\s*(AM|PM)$/i);
    if (!match) return trade.time.trim() ? "Other" : "Not specified";
    const rawHour = Number(match[1]) % 12 + (match[2].toUpperCase() === "PM" ? 12 : 0);
    return String(rawHour).padStart(2, "0") + ":00";
  });

  const exportData = () => {
    if (!isAdmin && plan !== "Elite") { setLockedExport(true); return; }
    const csvRows = ["date,symbol,side,entry_time,exit_time,entry_price,exit_price,quantity,pnl,reason,exit_type", ...allRows.map(({ date, trade }) => [date, trade.symbol, trade.side, trade.time, trade.exitTime || "", trade.entry, trade.exitPrice || "", trade.qty, String(trade.profit), trade.reason, trade.exit].map((value) => "\"" + String(value).replace(/"/g, "\"\"") + "\"").join(","))];
    const url = URL.createObjectURL(new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "discipline-secrets-trades.csv"; anchor.click(); URL.revokeObjectURL(url);
  };
  const chooseTab = (tab: TabName) => { if (!isAdmin && plan === "Free" && tab !== "Performance Summary") { setLocked(tab); return; } setActive(tab); };
  const tabsContent = active === "Performance Summary" ? (
    <div className="space-y-4">

      <SummaryGroup title="Account Overview" description="Balance and P&L summary" accent="text-info" border="border-info/60" items={[
        { label: `Initial Balance (${balanceCurrency})`, value: accountMoney(initialBalance) },
        { label: `Current Balance (${balanceCurrency})`, value: accountMoney(currentBalance) },
        { label: "P&L (Today)", value: todayRows.length ? money(todayPnl) : "—", tone: todayPnl > 0 ? "profit" : todayPnl < 0 ? "loss" : undefined },
        { label: "P&L (Selected month)", value: allRows.length ? money(netPnl) : "—", tone: netPnl > 0 ? "profit" : netPnl < 0 ? "loss" : undefined },
      ]} />
      <SummaryGroup title="Trading Activity" description="Trades and win performance" accent="text-profit" border="border-profit/60" items={[
        { label: "Trades (Today)", value: String(todayRows.length) }, { label: "Total Trades", value: String(allRows.length) },
        { label: "Profit in %", value: initialBalance && initialBalance > 0 && allRows.length ? (netPnl / initialBalance * 100).toFixed(2) + "%" : "—", tone: netPnl > 0 ? "profit" : netPnl < 0 ? "loss" : undefined },
        { label: "Win Rate", value: allRows.length ? (winners.length / allRows.length * 100).toFixed(1) + "%" : "—", tone: allRows.length ? "profit" : undefined },
      ]} />
      <SummaryGroup title="Performance Metrics" description="Selected month" accent="text-[#A78BFA]" border="border-[#A78BFA]/60" items={[
        { label: "Gross Profit · month", value: money(grossProfit), tone: "profit" }, { label: "Gross Loss · month", value: money(grossLoss), tone: "loss" },
        { label: "Best Single Trade", value: bestTrade ? money(bestTrade.trade.profit) : "—", tone: bestTrade && bestTrade.trade.profit > 0 ? "profit" : undefined, detail: bestTrade ? `${bestTrade.trade.symbol || "Trade"} · ${bestTrade.date}` : undefined },
        { label: "Worst Single Trade", value: worstTrade ? money(worstTrade.trade.profit) : "—", tone: worstTrade && worstTrade.trade.profit < 0 ? "loss" : undefined, detail: worstTrade ? `${worstTrade.trade.symbol || "Trade"} · ${worstTrade.date}` : undefined },
      ]} />
      <SummaryGroup title="Risk & Consistency" description="Drawdown and trading behavior" accent="text-warning" border="border-warning/60" items={[
        { label: "Best Day", value: bestDay ? money(bestDay.pnl) : "—", tone: bestDay && bestDay.pnl > 0 ? "profit" : undefined, detail: bestDay ? new Date(bestDay.date + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : undefined },
        { label: "Worst Day", value: worstDay ? money(worstDay.pnl) : "—", tone: worstDay && worstDay.pnl < 0 ? "loss" : undefined, detail: worstDay ? new Date(worstDay.date + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : undefined },
        { label: "Max Drawdown", value: dailyPerformance.length ? "−" + money(maxDrawdown).replace(/^[+−]/, "") : "—", tone: maxDrawdown > 0 ? "loss" : undefined },
        { label: "Win / Loss", value: <><span className="text-profit">{winners.length}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{losers.length}</span></> },
      ]} />
      <div className="grid gap-3 lg:grid-cols-2"><BreakdownTable title={monthLabel(month) + " · By Symbol"} rows={symbolGroups.slice(0, 8)} /><Panel title={monthLabel(month) + " · Daily P&L"}><div className="divide-y divide-border">{dailyRows.length ? dailyRows.map((row) => <div key={row.date} className="flex justify-between py-2 text-xs"><span>{new Date(row.date + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</span><b className={row.pnl < 0 ? "text-loss" : "text-profit"}>{money(row.pnl)}</b></div>) : <p className="py-8 text-center text-sm text-muted-foreground">No trades saved for this month.</p>}</div></Panel></div>
    </div>
  ) : active === "Visual Analytics" ? (
    <div className="space-y-4">

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6"><Metric label="Total Trades" value={String(monthRows.length)} /><Metric label="Win / Loss" value={<><span className="text-profit">{monthWins}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{monthLosses}</span></>} /><Metric label="Win Rate" value={monthRows.length ? (monthWins / monthRows.length * 100).toFixed(1) + "%" : "—"} tone={monthRows.length ? "profit" : ""} /><Metric label="Net P&L" value={money(monthRows.reduce((sum, row) => sum + (Number(row.trade.profit) || 0), 0))} tone={monthRows.reduce((sum, row) => sum + (Number(row.trade.profit) || 0), 0) < 0 ? "loss" : "profit"} /><Metric label="Profit Factor" value={monthGrossLoss ? (monthGrossProfit / monthGrossLoss).toFixed(2) : monthGrossProfit ? "∞" : "—"} /><Metric label="Avg Win / Loss" value={`${money(monthWins ? monthRows.filter(({trade}) => trade.profit > 0).reduce((s,{trade}) => s + trade.profit, 0) / monthWins : 0)} / ${money(monthLosses ? monthRows.filter(({trade}) => trade.profit < 0).reduce((s,{trade}) => s + trade.profit, 0) / monthLosses : 0)}`} /></div>
      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(260px,0.9fr)]">
        <Panel title="Win vs Loss Ratio" badge={<span className="trading-days-badge">Trading Days: {new Set(monthRows.map(row=>row.date)).size}</span>}><div className="relative mx-auto h-56 max-w-64"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{ name: "Wins", value: monthWins }, { name: "Losses", value: monthLosses }]} dataKey="value" innerRadius="65%" outerRadius="90%" stroke="none" isAnimationActive={false}><Cell fill="var(--profit)" /><Cell fill="var(--loss)" /></Pie></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><b className="text-2xl text-info">{monthWins + monthLosses ? (monthWins / (monthWins + monthLosses) * 100).toFixed(1) + "%" : "—"}</b><span className="text-xs text-muted-foreground">Win Rate</span></div></div><div className="space-y-2 text-xs"><div className="flex justify-between"><span>Trades Won</span><b className="text-profit">{monthWins}</b></div><div className="flex justify-between"><span>Trades Lost</span><b className="text-loss">{monthLosses}</b></div><div className="flex justify-between"><span>Total Trades</span><b>{monthRows.length}</b></div></div></Panel>
        <Panel title="Monthly Heatmap" badge={<YearNav year={heatYear} onChange={setHeatYear}/>}><HeatmapScroller><div className="min-w-[440px]"><div className="grid grid-cols-[28px_repeat(12,minmax(0,1fr))] gap-1 text-[9px] text-muted-foreground"><span/>{"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ").map((name) => <span key={name} className="text-center">{name}</span>)}</div>{["Mon","Tue","Wed","Thu","Fri"].map((day) => <div key={day} className="mt-1 grid grid-cols-[28px_repeat(12,minmax(0,1fr))] items-center gap-1 text-[9px]"><span className="text-muted-foreground">{day}</span>{Array.from({length:12},(_,m) => { const value = report.entries.filter(({date}) => date.startsWith(`${heatYear}-${String(m+1).padStart(2,"0")}-`) && new Date(date+"T12:00:00").toLocaleDateString("en-US",{weekday:"short"})===day).reduce((s,{trade}) => s + trade.profit,0); const activeDay = report.entries.some(({date}) => date.startsWith(`${heatYear}-${String(m+1).padStart(2,"0")}-`) && new Date(date+"T12:00:00").toLocaleDateString("en-US",{weekday:"short"})===day); return <span key={m} title={`${day} · ${monthLabel(new Date(heatYear,m,1))}: ${money(value)}`} className={cn("h-6 rounded-sm",!activeDay?"bg-muted/60":value>0?"bg-profit/80":value<0?"bg-loss/80":"bg-muted")}/>})}</div>)}</div></HeatmapScroller><div className="mt-4 flex flex-wrap gap-3 text-[10px] text-muted-foreground"><span className="text-profit">■ Profit Day</span><span className="text-loss">■ Loss Day</span><span>■ No Trade</span></div></Panel>
        <Panel title="Monthly P&L Calendar" className="xl:row-span-2"><div className="mb-3 flex justify-center"><MonthNav value={month} onChange={setMonth}/></div><div className="grid grid-cols-7 gap-1 text-center text-[10px] sm:gap-1.5 sm:text-xs">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day} className="py-1 text-muted-foreground">{day}</span>)}{Array.from({ length: calendarOffset }, (_, index) => <span key={"empty-" + index} />)}{Array.from({ length: calendarDays }, (_, index) => { const day = index + 1; const value = pnlByDate.get(day); return <button type="button" key={day} aria-label={`Open journal for ${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`} onClick={()=>{requestJournalDate(`${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`);onOpenJournal?.();}} className={cn("flex min-h-10 flex-col items-center justify-center rounded-md border border-border bg-background p-0.5 text-[10px] hover:border-info focus-visible:ring-2 focus-visible:ring-info sm:min-h-12 sm:text-xs", value !== undefined && (value < 0 ? "border-loss/50 bg-loss/20 text-loss" : "border-profit/50 bg-profit/20 text-profit"))}><span>{day}</span>{value !== undefined && <span className="max-w-full truncate text-[8px] sm:text-[9px]">{money(value)}</span>}</button>; })}</div><div className="mt-3 flex justify-between border-t border-border pt-2 text-[10px]"><span>Profit days <b className="text-profit">{dailyRows.filter((row) => row.pnl > 0).length}</b></span><span>Loss days <b className="text-loss">{dailyRows.filter((row) => row.pnl < 0).length}</b></span></div><div className={cn("mt-2 rounded-md border p-2 text-center text-sm", dailyRows.reduce((sum,row) => sum+row.pnl,0)<0?"border-loss/30 bg-loss/10":"border-profit/30 bg-profit/10")}>Month P&amp;L: <b className={dailyRows.reduce((sum,row) => sum+row.pnl,0)<0?"text-loss":"text-profit"}>{money(dailyRows.reduce((sum,row) => sum+row.pnl,0))}</b></div></Panel>
        <Panel title="Account Growth"><div className="h-48">{equity.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={equity} margin={{ left: 0, right: 6, top: 8 }}><defs><linearGradient id="journal-equity" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--info)" stopOpacity={0.4} /><stop offset="100%" stopColor="var(--info)" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="date" tick={{ fill: "var(--muted-foreground)", fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis width={58} tick={{ fill: "var(--muted-foreground)", fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(value) => "₹" + Number(value).toLocaleString("en-IN")} /><Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 }} formatter={(value: number) => [money(value), "Equity"]} /><Area dataKey="equity" stroke="var(--info)" fill="url(#journal-equity)" isAnimationActive={false} /></AreaChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Add trades to see account growth.</div>}</div></Panel>
        <Panel title="Portfolio Allocation"><div className="h-48">{symbolGroups.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={symbolGroups.slice(0,6).map((row) => ({name:row.label,value:row.trades}))} dataKey="value" nameKey="name" innerRadius="42%" outerRadius="68%" label={({name,percent}) => `${name} ${Math.round((percent||0)*100)}%`} labelLine stroke="none" isAnimationActive={false}>{["var(--profit)","var(--info)","#8B5CF6","#0EA5E9","var(--warning)","var(--muted-foreground)"].map((color,index) => <Cell key={index} fill={color}/>)}</Pie></PieChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Add symbols to see allocation.</div>}</div></Panel>
      </div>
    </div>
  ) : (
    <div className="space-y-4">

      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
<Panel title="Session Analysis"><div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs"><span>Total P&amp;L <b className={monthRows.reduce((sum,{trade}) => sum+trade.profit,0)<0?"text-loss":"text-profit"}>{money(monthRows.reduce((sum,{trade}) => sum+trade.profit,0))}</b></span><span>Total Trades <b>{monthRows.length}</b></span><span>Win % <b>{monthRows.length ? (monthWins/monthRows.length*100).toFixed(0) : 0}%</b></span></div><div className="mb-2 flex justify-end gap-1">{sessionGroups.length>3&&<><button aria-label="Previous sessions" onClick={()=>setSessionPage((page)=>Math.max(0,page-1))} disabled={sessionPage===0} className="rounded border border-border px-2 py-1 text-sm disabled:opacity-40">‹</button><button aria-label="Next sessions" onClick={()=>setSessionPage((page)=>Math.min(Math.ceil(sessionGroups.length/3)-1,page+1))} disabled={sessionPage>=Math.ceil(sessionGroups.length/3)-1} className="rounded border border-border px-2 py-1 text-sm disabled:opacity-40">›</button></>}</div><div className="grid gap-2 sm:grid-cols-3">{sessionGroups.slice(sessionPage*3,sessionPage*3+3).map((row) => <div key={row.label} className="rounded-lg border border-border bg-background p-3"><b className="text-sm">{row.label}</b><p className={cn("my-1 text-lg font-semibold",row.net<0?"text-loss":"text-profit")}>{money(row.net)}</p><div className="my-2 h-2 rounded-full bg-muted"><div className={cn("h-full rounded-full",row.net<0?"bg-loss":"bg-profit")} style={{width:`${row.winRate}%`}}/></div><p className="text-xs">Trades <span className="float-right">{row.trades}</span></p><p className="mt-1 text-xs">Win Rate <span className="float-right">{row.winRate.toFixed(0)}%</span></p><p className="mt-1 text-xs">Net P&amp;L <b className={cn("float-right",row.net<0?"text-loss":"text-profit")}>{money(row.net)}</b></p></div>)}{!sessionGroups.length && <p className="col-span-full py-8 text-center text-xs text-muted-foreground">Add session details to your journal.</p>}</div></Panel>
        <AnalyticsBarTable title="Weekday Analysis" first="Weekday" rows={weekdayGroups}/>
        <AnalyticsBarTable title="Stock Performance" first="Stock" rows={symbolGroups}/>
        <AnalyticsBarTable title="Hour of Day Analysis" first="Hour" rows={hourGroups}/>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4"><AnalyticsBarTable title="Buy vs Sell" first="Side" rows={sideGroups}/><AnalyticsBarTable title="By Entry Reason / Setup" first="Setup" rows={reasonGroups}/><AnalyticsBarTable title="By Correction" first="Correction" rows={groupTrades(monthRows,(trade)=>trade.correction)}/><AnalyticsBarTable title="By Exit Type" first="Exit Type" rows={exitGroups}/></div>
    </div>
  );

  const swipe=useTabSwipe(tabs,active,chooseTab);
  if(!isAccessReady&&active!=="Performance Summary")return <p role="status" className="text-sm text-muted-foreground">Checking access…</p>;
  return <div {...swipe} className="tab-swipe-page analytics-page space-y-4 lg:px-16 xl:px-24">
    {report.entries.some(entry => entry.isSample) && <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">{demo?"Demo · 12 sample days each in October, November and December 2026. Your actual records are unchanged.":"Sample trades are included for demonstration. Clear Sample Data in Journal to remove them from analytics."}</p>}
    <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
      <div role="tablist" aria-label="Analytics views" className="mobile-tab-group swipe-tabs basis-full min-w-0 flex-1 border-b border-border sm:basis-auto">
        {tabs.map((tab) => <button key={tab} role="tab" aria-selected={active === tab} onClick={() => chooseTab(tab)} className={cn("shrink-0 border-b-2 px-3 py-2.5 text-center text-[11px] font-medium leading-tight sm:shrink-0 sm:px-5 sm:py-3 sm:text-sm", active === tab ? "border-info text-info" : "border-transparent text-muted-foreground hover:text-foreground")}>{tab}</button>)}
      </div>
      <div role="group" aria-label="Analytics date and export" className="analytics-toolbar-actions"><MonthNav value={month} onChange={setMonth} /><button onClick={exportData} className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border px-2.5 py-2 text-xs font-medium hover:bg-surface-alt"><Download className="size-3.5" />Export Data</button></div>
    </div>
    <div role="tabpanel" aria-label={active}>{tabsContent}</div>
    {locked && <LockedFeature title={locked + " is a Pro feature"} description="Upgrade to Pro or Elite to unlock this analytics section." onClose={() => setLocked(null)} onUpgrade={() => { setLocked(null); onMembership?.(); }} />}
    {lockedExport && <LockedFeature title="Export Data is an Elite feature" description="Choose the Elite plan to export your journal trades." onClose={() => setLockedExport(false)} onUpgrade={() => { setLockedExport(false); onMembership?.(); }} />}
  </div>;
}
