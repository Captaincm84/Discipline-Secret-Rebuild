import { useEffect, useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Pie, PieChart, Cell } from "recharts";
import {
  BarChart3, LayoutDashboard, NotebookPen, LineChart, CandlestickChart, Newspaper, ListTodo, Users, PlaySquare,
  BookOpen, PenSquare, Settings, HelpCircle, Crown, ArrowRight, Calendar, ChevronDown, Bell, User, Coins, Wallet,
  TrendingDown, BarChart, ArrowLeftRight, Layers, Sigma, Trophy, Info, ArrowDownRight, TrendingUp, CalendarDays,
  Activity, ChevronRight, CheckCircle2, Circle, Check, Menu, X, Landmark, Building2, Rocket, ShieldCheck, LogIn, LogOut, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { news, notifications, ranges, type Range, type Priority } from "./data";
import { useAccess, type MembershipPlan } from "@/components/access/AccessContext";
import { LockedFeature } from "@/components/access/LockedFeature";
import { isSupabaseConfigured, supabaseAuth } from "@/lib/supabase";
import { JOURNAL_CHANGED_EVENT, TODO_CHANGED_EVENT, readTodoTasks } from "@/lib/journal-store";
import { getJournalDayKey, useJournalReport } from "@/lib/journal-report";

const navMain: [string, LucideIcon][] = [
  ["Home", LayoutDashboard], ["Journal", NotebookPen], ["Analytics", LineChart],
  ["TradingView Charts", CandlestickChart], ["Market Overview", BarChart3], ["News", Newspaper], ["To-Do List", ListTodo],
];
const navMore: [string, LucideIcon][] = [
  ["Membership", Users], ["Tutorials", PlaySquare], ["E-Book Store", BookOpen], ["Blog", PenSquare],
  ["Settings", Settings], ["Help & Support", HelpCircle], ["Admin Panel", ShieldCheck],
];

const fmt = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(2);

function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("min-w-0 rounded-lg border border-border bg-card p-4", className)}>{children}</section>;
}

function Sidebar({ active, onSelect, open, onClose }: { active: string; onSelect: (s: string) => void; open: boolean; onClose: () => void }) {
  const item = ([label, Icon]: [string, LucideIcon]) => (
    <button key={label} onClick={() => { onSelect(label); onClose(); }} aria-current={active === label ? "page" : undefined}
      className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
        active === label ? "bg-primary text-primary-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent")}>
      <Icon className="size-5 shrink-0" strokeWidth={1.75} />{label}
    </button>
  );
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-background/70 lg:hidden" onClick={onClose} />}
      <aside className={cn("fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-sidebar-border bg-sidebar p-3 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full")}>
        <div className="mb-4 flex items-center justify-between px-2 py-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-8 text-primary" strokeWidth={2.5} />
            <span className="text-lg font-bold leading-5 text-foreground">Discipline<br />Secrets</span>
          </div>
          <button className="lg:hidden" onClick={onClose} aria-label="Close menu"><X className="size-5" /></button>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {navMain.map(item)}
          <div className="my-2 border-t border-sidebar-border" />
          {navMore.map(item)}
        </nav>
        <button className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-card p-3 text-left hover:bg-surface-alt">
          <Crown className="size-6 text-warning" />
          <span className="flex-1"><span className="block text-sm font-semibold text-warning">Go Premium</span>
            <span className="text-xs text-muted-foreground">Unlock advanced features</span></span>
          <ArrowRight className="size-4" />
        </button>
      </aside>
    </>
  );
}

function Kpi({ icon: Icon, label, value, sub, tone }: { icon: LucideIcon; label: string; value: string; sub?: string; tone?: "profit" | "loss" }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-3">
      <Icon className={cn("mt-0.5 size-5 shrink-0", tone === "loss" ? "text-loss" : tone === "profit" ? "text-profit" : "text-muted-foreground")} strokeWidth={1.75} />
      <div className="min-w-0">
        <p className="truncate text-xs text-muted-foreground">{label}</p>
        <p className={cn("text-lg font-semibold tabular-nums", tone === "loss" ? "text-loss" : tone === "profit" ? "text-profit" : "text-foreground")}>{value}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
    </div>
  );
}

const prioClass: Record<Priority, string> = {
  High: "bg-loss/20 text-loss", Medium: "bg-surface-alt text-muted-foreground", Low: "bg-profit/20 text-profit",
};
const newsIcon = { market: Landmark, fed: Building2, rally: Rocket };
type HomeTask = { id: string; title: string; date: string; done: boolean; priority: Priority };

type DashboardPage = "Home" | "Journal" | "Analytics" | "TradingView Charts" | "Market Overview" | "News" | "To-Do List" | "Membership" | "Tutorials" | "E-Book Store" | "Blog" | "Settings" | "Help & Support" | "Admin Panel";

export function Dashboard({ renderPage }: { renderPage: (active: DashboardPage, onNavigate: (page: DashboardPage) => void) => ReactNode }) {
  const [active, setActive] = useState("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [range, setRange] = useState<Range>("30");
  const [rangeOpen, setRangeOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unread, setUnread] = useState(notifications.length);
  const [tasks, setTasks] = useState<HomeTask[]>(() => readTodoTasks<HomeTask>());
  const [journalVersion, setJournalVersion] = useState(0);
  const [lockedPage, setLockedPage] = useState<DashboardPage | null>(null);
  const { plan, role, isAdmin, setPlan, setRole, isPreview } = useAccess();
  const [profileOpen, setProfileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const journalReport = useJournalReport();

  useEffect(() => {
    const refresh = () => { setJournalVersion((n) => n + 1); setTasks(readTodoTasks<HomeTask>()); };
    const goHome = () => setActive("Home");
    window.addEventListener(JOURNAL_CHANGED_EVENT, refresh);
    window.addEventListener(TODO_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("discipline-go-home", goHome);
    return () => { window.removeEventListener(JOURNAL_CHANGED_EVENT, refresh); window.removeEventListener(TODO_CHANGED_EVENT, refresh); window.removeEventListener("storage", refresh); window.removeEventListener("discipline-go-home", goHome); };
  }, []);

  const todayKey = getJournalDayKey(new Date(), journalReport.resetTime);
  const startDate = new Date(`${todayKey}T12:00:00`); startDate.setDate(startDate.getDate() - Number(range) + 1);
  const groupedJournalDays = new Map<string, typeof journalReport.entries>();
  journalReport.entries.forEach((entry) => groupedJournalDays.set(entry.date, [...(groupedJournalDays.get(entry.date) || []), entry]));
  const allJournalDays = [...groupedJournalDays.entries()].sort(([a],[b]) => a.localeCompare(b));
  const rangeStart = `${startDate.getFullYear()}-${String(startDate.getMonth()+1).padStart(2,"0")}-${String(startDate.getDate()).padStart(2,"0")}`;
  const journalDays = allJournalDays.filter(([key]) => key >= rangeStart && key <= todayKey);
  const journalRows = journalDays.flatMap(([, entries]) => entries.map(({trade}) => trade));
  const allJournalRows = allJournalDays.flatMap(([date, entries]) => entries.map(({trade}) => ({ ...trade, date })));
  const dailyRows = allJournalRows.filter((row) => row.date === todayKey);
  const journalPnl = allJournalRows.reduce((sum, row) => sum + (Number(row.profit) || 0), 0);
  const todayPnl = dailyRows.reduce((sum, row) => sum + (Number(row.profit) || 0), 0);
  const winners = allJournalRows.filter((row) => row.profit > 0), losers = allJournalRows.filter((row) => row.profit < 0);
  const grossProfit = winners.reduce((sum,row)=>sum+(Number(row.profit)||0),0);
  const grossLoss = losers.reduce((sum,row)=>sum+Math.abs(Number(row.profit)||0),0);
  const initialBalance = journalReport.initialBalance;
  const currentBalance = journalReport.source === "mt5" ? journalReport.currentBalance : initialBalance === null ? null : initialBalance + journalPnl;
  const formatAccountBalance = (value: number | null) => value === null ? "—" : `${journalReport.source === "mt5" && journalReport.currency ? journalReport.currency + " " : ""}${value.toLocaleString("en-IN", {minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : null;
  const dailyPnlValues = allJournalDays.map(([, entries]) => entries.reduce((sum, {trade}) => sum + (Number(trade.profit) || 0), 0));
  const bestDayPnl = dailyPnlValues.length ? Math.max(...dailyPnlValues) : null;
  const worstDayPnl = dailyPnlValues.length ? Math.min(...dailyPnlValues) : null;
  let runningBalance = initialBalance;
  const equityLine = allJournalDays.flatMap(([date, entries]) => {
    if (runningBalance === null) return [];
    runningBalance += entries.reduce((sum,{trade})=>sum+(Number(trade.profit)||0),0);
    if (date < rangeStart || date > todayKey) return [];
    return [{d:new Date(`${date}T12:00:00`).toLocaleDateString("en-IN",{day:"numeric",month:"short"}),v:runningBalance}];
  });
  const recentJournalTrades = [...allJournalRows].reverse().slice(-5).reverse().map((row,index) => ({ id:index+1,date:`${row.date} · ${row.time || ""}`,symbol:row.symbol || "—",type:row.side,entry:row.entry || "—",exit:row.exit || "—",qty:row.qty || "—",pnl:Number(row.profit)||0,reason:row.reason || row.exit || "—" }));  const shownTasks = tasks.filter((task) => task.date === todayKey);
  const bestTrade = allJournalRows.length ? allJournalRows.reduce((best, row) => row.profit > best.profit ? row : best) : null;
  const worstTrade = allJournalRows.length ? allJournalRows.reduce((worst, row) => row.profit < worst.profit ? row : worst) : null;
  const done = shownTasks.filter((task) => task.done).length;
  const pct = shownTasks.length ? Math.round((done / shownTasks.length) * 100) : 0;
  void journalVersion;

  const selectPage = (page: string) => {
    if (!isAdmin && page === "Admin Panel") { setLockedPage("Admin Panel"); return; }
    if (!isAdmin && page === "Tutorials" && plan !== "Elite") { setLockedPage("Tutorials"); return; }
    setActive(page);
  };

  const chartData = equityLine;
  const donut = [{ v: winners.length }, { v: losers.length }];
  const excludedGutterPages = ["Journal", "Tutorials", "Blog", "E-Book Store"];
  const pageGutter = excludedGutterPages.includes(active) ? "p-4 lg:p-6" : "p-4 lg:px-10 xl:px-[72px] lg:py-6";
  const headerGutter = excludedGutterPages.includes(active) ? "lg:px-6" : "lg:px-10 xl:px-[72px]";

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      <Sidebar active={active} onSelect={selectPage} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="min-w-0 flex-1">
        <header className={`sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur ${headerGutter}`}>
          <div className="flex items-center gap-2">
            {isPreview && <><label className="sr-only" htmlFor="access-preview">Preview access</label><select id="access-preview" aria-label="Preview access · frontend only" value={role === "Admin" ? "Admin" : plan} onChange={(event) => { const value = event.target.value; if (value === "Admin") setRole("Admin"); else { setRole("Member"); setPlan(value as MembershipPlan); } }} className="max-w-[130px] rounded-md border border-input bg-card px-2 py-2 text-xs font-medium text-foreground outline-none focus:ring-1 focus:ring-primary sm:max-w-none"><option value="Free">Preview · Free</option><option value="Pro">Preview · Pro</option><option value="Elite">Preview · Elite</option><option value="Admin">Preview · Admin</option></select></>}
            <button className="rounded-md p-2 hover:bg-card lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu className="size-5" /></button>
          </div>
          <div className="flex items-center gap-2">
            {active === "Home" && <div className="relative">
              <button onClick={() => { setRangeOpen(!rangeOpen); setNotifOpen(false); }}
                className="flex items-center gap-2 rounded-md border border-input bg-card px-3 py-2 text-sm whitespace-nowrap hover:bg-surface-alt">
                <Calendar className="size-4" />{ranges.find((r) => r.value === range)!.label}<ChevronDown className="size-4" />
              </button>
              {rangeOpen && (
                <div className="absolute right-0 mt-1 w-44 rounded-md border border-border bg-popover p-1 shadow-lg">
                  {ranges.map((r) => (
                    <button key={r.value} onClick={() => { setRange(r.value); setRangeOpen(false); }}
                      className="flex w-full items-center justify-between rounded px-3 py-2 text-sm whitespace-nowrap hover:bg-surface-alt">
                      {r.label}{r.value === range && <Check className="size-4 text-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>}
            <div className="relative">
              <button aria-label="Notifications" onClick={() => { setNotifOpen(!notifOpen); setRangeOpen(false); }}
                className="relative rounded-full p-2 hover:bg-card">
                <Bell className="size-5" />
                {unread > 0 && <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-loss text-[10px] font-semibold">{unread}</span>}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-1 w-72 rounded-md border border-border bg-popover shadow-lg">
                  <div className="flex items-center justify-between border-b border-border px-3 py-2">
                    <span className="text-sm font-semibold">Notifications</span>
                    <button className="text-xs text-primary hover:underline" onClick={() => setUnread(0)}>Mark all as read</button>
                  </div>
                  {notifications.map((n, i) => (
                    <div key={n.id} className="flex gap-2 border-b border-border px-3 py-2 last:border-0">
                      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", i < unread ? "bg-primary" : "bg-transparent")} />
                      <div className="min-w-0 flex-1"><p className="text-sm font-medium">{n.title}</p><p className="text-xs text-muted-foreground">{n.sub}</p></div>
                      <span className="text-xs text-muted-foreground">{n.ago}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="relative">
              <button aria-label="Profile" aria-haspopup="menu" aria-expanded={profileOpen} onClick={() => setProfileOpen((open) => !open)} className="rounded-full bg-card p-2 hover:bg-surface-alt"><User className="size-5" /></button>
              {profileOpen && <div role="menu" className="absolute right-0 mt-2 w-44 rounded-lg border border-border bg-popover p-1.5 shadow-xl">
                <button role="menuitem" onClick={() => { setProfileOpen(false); if (isPreview) { setAuthMessage(""); setAuthModalOpen(true); } else window.dispatchEvent(new CustomEvent("discipline-open-auth", { detail: { mode: "signin" } })); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-alt"><LogIn className="size-4 text-info"/>Sign in</button>
                <button role="menuitem" onClick={async () => { setProfileOpen(false); if (!isSupabaseConfigured) { setAuthMessage("Supabase keys are required before Google login can start."); setAuthModalOpen(true); return; } try { await supabaseAuth.signInWithGoogle(); } catch (error) { setAuthMessage(error instanceof Error ? error.message : "Google login failed."); setAuthModalOpen(true); } }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-alt"><span className="w-4 text-center font-bold">G</span>Login</button>
                <button role="menuitem" disabled={!supabaseAuth.readSession()} onClick={async () => { setProfileOpen(false); await supabaseAuth.signOut().catch(() => undefined); window.dispatchEvent(new Event("discipline-auth-changed")); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"><LogOut className="size-4"/>Logout</button>
              </div>}
            </div>
          </div>
        </header>

        {active === "Home" ? (
        <main className={`space-y-4 ${pageGutter}`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-8">
            <Kpi icon={Coins} label="Initial Balance" value={formatAccountBalance(initialBalance)} />
            <Kpi icon={Wallet} label="Current Balance" value={formatAccountBalance(currentBalance)} />
            <Kpi icon={TrendingDown} label="P&L (Today)" value={dailyRows.length ? fmt(todayPnl) : "—"} tone={todayPnl < 0 ? "loss" : todayPnl > 0 ? "profit" : undefined} />
            <Kpi icon={BarChart} label="P&L (Overall)" value={journalRows.length ? fmt(journalPnl) : "—"} tone={journalPnl < 0 ? "loss" : journalPnl > 0 ? "profit" : undefined} />
            <Kpi icon={ArrowLeftRight} label="Trades (Today)" value={String(dailyRows.length)} />
            <Kpi icon={Layers} label="Total Trades" value={String(journalRows.length)} />
            <Kpi icon={Sigma} label="Profit Factor" value={profitFactor === null ? "—" : Number.isFinite(profitFactor) ? profitFactor.toFixed(2) : "∞"} />
            <Kpi icon={Trophy} label="Win Rate" value={journalRows.length ? `${(winners.length / journalRows.length * 100).toFixed(1)}%` : "—"} tone={journalRows.length ? "profit" : undefined} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-[1.3fr_1fr_0.9fr]">
            <Card className="lg:col-span-2 2xl:col-span-1">
              <h2 className="flex items-center gap-2 text-base font-semibold">Account Equity <Info className="size-4 text-muted-foreground" /></h2>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <span className="text-3xl font-semibold tabular-nums">{formatAccountBalance(currentBalance)}</span>
                {journalRows.length > 0 && <span className={cn("flex items-center gap-1 rounded px-2 py-0.5 text-sm font-medium", journalPnl < 0 ? "bg-loss/20 text-loss" : "bg-profit/20 text-profit")}>{journalPnl < 0 ? <ArrowDownRight className="size-4"/> : <TrendingUp className="size-4"/>}{fmt(journalPnl)}</span>}
              </div>
              <div className="mt-2 h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ left: -16, right: 8, top: 8 }}>
                    <defs><linearGradient id="eq" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--profit)" stopOpacity={0.5} /><stop offset="100%" stopColor="var(--profit)" stopOpacity={0.02} />
                    </linearGradient></defs>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="d" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
                    <YAxis domain={(["auto", "auto"])} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => v.toLocaleString()} />
                    <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 }} labelStyle={{ display: "none" }} formatter={(v: number) => [v.toFixed(2), "Equity"]} />
                    <Area type="monotone" dataKey="v" stroke="var(--profit)" strokeWidth={2} fill="url(#eq)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <h2 className="text-base font-semibold">Trade Performance</h2>
              <div className="mt-2 grid grid-cols-1 items-center gap-4 sm:grid-cols-[auto_1fr]">
                <div className="relative mx-auto size-36">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={donut} dataKey="v" innerRadius="72%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
                      <Cell fill="var(--profit)" /><Cell fill="var(--loss)" /></Pie></PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-semibold">{journalRows.length}</span><span className="text-xs text-muted-foreground">Trades</span></div>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-profit" />Win Trades</span><b className="text-profit">{winners.length}</b></div>
                  <div className="flex justify-between"><span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-loss" />Loss Trades</span><b className="text-loss">{losers.length}</b></div>
                  <div className="flex justify-between border-t border-border pt-2 text-xs"><span>Gross Profit · all trades</span><b className="text-profit">{fmt(grossProfit)}</b></div>
                  <div className="flex justify-between text-xs"><span>Gross Loss · all trades</span><b className="text-loss">{fmt(grossLoss)}</b></div>
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <div className="rounded-md bg-profit/15 p-2 text-center"><p className="text-xs text-muted-foreground">Avg Win</p><p className="text-lg font-semibold text-profit">{winners.length ? fmt(winners.reduce((s,r)=>s+r.profit,0)/winners.length) : "—"}</p></div>
                    <div className="rounded-md bg-loss/15 p-2 text-center"><p className="text-xs text-muted-foreground">Avg Loss</p><p className="text-lg font-semibold text-loss">{losers.length ? fmt(losers.reduce((s,r)=>s+r.profit,0)/losers.length) : "—"}</p></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2"><div className="rounded-md bg-profit/10 p-2 text-center"><p className="text-[11px] text-muted-foreground">Best Trade</p><p className="text-sm font-semibold text-profit">{bestTrade ? fmt(bestTrade.profit) : "—"}</p></div><div className="rounded-md bg-loss/10 p-2 text-center"><p className="text-[11px] text-muted-foreground">Worst Trade</p><p className="text-sm font-semibold text-loss">{worstTrade ? fmt(worstTrade.profit) : "—"}</p></div></div>
                </div>
              </div>
            </Card>

            <Card>
              <h2 className="text-base font-semibold">Quick Stats</h2>
              <ul className="mt-2 divide-y divide-border text-sm">
                {([
                  [TrendingUp, "Best Day", bestDayPnl === null ? "—" : fmt(bestDayPnl), bestDayPnl === null ? "" : bestDayPnl > 0 ? "text-profit" : bestDayPnl < 0 ? "text-loss" : ""],
                  [ArrowDownRight, "Worst Day", worstDayPnl === null ? "—" : fmt(worstDayPnl), worstDayPnl === null ? "" : worstDayPnl > 0 ? "text-profit" : worstDayPnl < 0 ? "text-loss" : ""],
                  [Coins, "Gross Profit", fmt(grossProfit), "text-profit"], [Wallet, "Gross Loss", fmt(grossLoss), "text-loss"],
                  [Sigma, "Profit Factor", profitFactor === null ? "—" : Number.isFinite(profitFactor) ? profitFactor.toFixed(2) : "∞", ""],
                  [CalendarDays, "Trading Days", String(allJournalDays.filter(([,entries])=>entries.length).length), ""],                ] as [LucideIcon, string, string, string][]).map(([I, l, v, c]) => (
                  <li key={l} className="flex items-center gap-3 py-2.5"><I className="size-4 text-muted-foreground" strokeWidth={1.75} /><span className="flex-1">{l}</span><span className={cn("font-semibold tabular-nums", c)}>{v}</span></li>
                ))}
              </ul>
            </Card>
          </div>

          <Card className="p-0">
            <div className="flex items-center justify-between px-4 pt-4">
              <h2 className="text-base font-semibold">Recent Trades (Last 5)</h2>
              <button onClick={() => setActive("Journal")} className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">View Journal <ArrowRight className="size-4" /></button>
            </div>
            <div className="hidden overflow-x-auto p-4 pt-2 md:block">
              <table className="w-full min-w-[760px] text-sm">
                <thead><tr className="border-b border-border text-xs text-muted-foreground">
                  {["#", "Date & Time", "Symbol", "Type", "Entry", "Exit", "Qty", "P&L", "Reason"].map((h, i) => (
                    <th key={h} className={cn("py-2 font-medium", i >= 4 && i <= 7 ? "text-right" : "text-left", i === 8 && "pl-6")}>{h}</th>))}
                </tr></thead>
                <tbody>{recentJournalTrades.map((t) => (
                  <tr key={t.id} className="border-b border-border last:border-0 hover:bg-surface-alt/40">
                    <td className="py-2.5">{t.id}</td><td>{t.date}</td><td>{t.symbol}</td>
                    <td><span className={cn("rounded px-2 py-0.5 text-xs font-medium", t.type === "Buy" ? "bg-profit/20 text-profit" : "bg-loss/20 text-loss")}>{t.type}</span></td>
                    <td className="text-right tabular-nums">{t.entry}</td><td className="text-right tabular-nums">{t.exit}</td><td className="text-right">{t.qty}</td>
                    <td className={cn("text-right font-semibold tabular-nums", t.pnl >= 0 ? "text-profit" : "text-loss")}>{fmt(t.pnl)}</td>
                    <td className="pl-6">{t.reason}</td>
                </tr>))}{recentJournalTrades.length === 0 && <tr><td colSpan={9} className="py-8 text-center text-sm text-muted-foreground">No trades yet. Your dashboard will fill in after you add trades.</td></tr>}</tbody>
              </table>
            </div>
            <ul className="divide-y divide-border p-2 md:hidden">
              {recentJournalTrades.map((t) => (
                <li key={t.id} className="space-y-1 p-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-semibold">#{t.id} {t.symbol}
                      <span className={cn("rounded px-2 py-0.5 text-xs font-medium", t.type === "Buy" ? "bg-profit/20 text-profit" : "bg-loss/20 text-loss")}>{t.type}</span></span>
                    <span className={cn("font-semibold tabular-nums", t.pnl >= 0 ? "text-profit" : "text-loss")}>{fmt(t.pnl)}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{t.date} · Qty {t.qty}</p>
                  <p className="text-xs text-muted-foreground">{t.entry} → {t.exit} · {t.reason}</p>
                </li>))}{recentJournalTrades.length === 0 && <li className="p-6 text-center text-xs text-muted-foreground">No trades yet.</li>}
            </ul>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2"><h2 className="flex items-center gap-2 text-base font-semibold"><Newspaper className="size-5 text-info" />Latest News</h2><span className="rounded-full border border-info/30 bg-info/10 px-2 py-0.5 text-[10px] font-medium text-info">Sample data</span></div>
                <button onClick={() => setActive("News")} className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">View All <ArrowRight className="size-4" /></button>
              </div>
              <ul className="mt-2 divide-y divide-border">
                {news.map((n) => { const I = newsIcon[n.kind]; return (
                  <li key={n.title} className="flex items-center gap-3 py-2.5">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-surface-alt"><I className="size-6 text-info" strokeWidth={1.75} /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{n.title}</p><p className="truncate text-xs text-muted-foreground">{n.sub}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{n.kind === "fed" ? "Central Banks" : n.kind === "rally" ? "Equities" : "Markets"} · Sample data</p></div>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">{n.ago}<span className="size-2 rounded-full bg-primary" /></span>
                  </li>); })}
              </ul>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold"><CheckCircle2 className="size-5 text-profit" />My Tasks</h2>
                <button onClick={() => setActive("To-Do List")} className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">View All <ArrowRight className="size-4" /></button>
              </div>
              <p className="mt-2 text-sm font-medium">{shownTasks.length ? `${done} of ${shownTasks.length} completed` : "No tasks yet"}</p>
              <div className="mt-2 flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-alt"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} /></div>
                <span className="text-sm font-semibold">{pct}%</span>
              </div>
              <ul className="mt-2">
                {shownTasks.slice(0, 3).map((t) => (
                  <li key={t.id} className="flex items-center gap-3 rounded-md px-1 py-1.5 hover:bg-surface-alt/40">
                    <button role="checkbox" aria-checked={t.done} aria-label={t.title}
                      onClick={() => setTasks((ts) => { const next = ts.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)); try { localStorage.setItem("discipline-secrets.todo-tasks.v1", JSON.stringify(next)); window.dispatchEvent(new Event(TODO_CHANGED_EVENT)); } catch { /* Current page state remains responsive if storage is unavailable. */ } return next; })}>
                      {t.done ? <CheckCircle2 className="size-5 text-profit" /> : <Circle className="size-5 text-muted-foreground" />}
                    </button>
                    <span className={cn("min-w-0 flex-1 truncate text-sm", t.done && "text-muted-foreground line-through")}>{t.title}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", prioClass[t.priority] || prioClass.Medium)}>{t.priority || "Medium"}</span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </li>))}{!isPreview && <li className="py-5 text-center text-xs text-muted-foreground">Your tasks will appear here.</li>}
              </ul>
            </Card>
          </div>
        </main>
        ) : active !== "Home" ? (
          <main className={`space-y-4 ${pageGutter}`}>{renderPage(active as DashboardPage, setActive)}</main>
        ) : (
          <div className="flex h-[60vh] flex-col items-center justify-center gap-2 p-6 text-center">
            <p className="text-lg font-semibold">{active}</p>
            <p className="text-sm text-muted-foreground">This section is coming soon.</p>
            <button onClick={() => setActive("Home")} className="mt-2 rounded-md bg-[#1E5BF0] px-4 py-2 text-sm font-bold text-white hover:bg-[#194ed0]">Back to Home</button>
          </div>
        )}
      </div>
      {authModalOpen && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4"><section role="dialog" aria-modal="true" aria-labelledby="profile-login-title" className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 id="profile-login-title" className="text-lg font-semibold">Sign in</h2><button aria-label="Close sign in" onClick={()=>setAuthModalOpen(false)} className="rounded p-1 text-muted-foreground hover:bg-surface-alt"><X className="size-4"/></button></div><p className="mt-1 text-xs text-muted-foreground">Sign in with Google or email and password.</p><button type="button" disabled className="mt-4 flex w-full items-center justify-center gap-2 rounded-md border border-border px-3 py-2.5 text-sm font-medium opacity-50"><b>G</b>Continue with Google</button><div className="my-3 flex items-center gap-2 text-[10px] uppercase tracking-wide text-muted-foreground"><span className="h-px flex-1 bg-border"/>or email<span className="h-px flex-1 bg-border"/></div><form onSubmit={(event)=>{event.preventDefault();setAuthMessage("Connect Supabase Project URL and public anon key to enable sign in.");}} className="space-y-3"><label className="block space-y-1.5 text-xs font-medium">Email<input type="email" defaultValue="trader@example.com" className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm"/></label><label className="block space-y-1.5 text-xs font-medium">Password<input type="password" defaultValue="ExamplePass123!" className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm"/></label><button className="w-full rounded-md bg-[#1E5BF0] px-3 py-2.5 text-sm font-semibold text-white">Sign in with email</button></form><p className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-2.5 text-xs text-warning">Supabase is not connected. These are example values only; authentication is unavailable until project keys are configured.</p>{authMessage&&<p role="status" className="mt-2 text-xs text-info">{authMessage}</p>}</section></div>}
      {lockedPage && <LockedFeature title={lockedPage === "Admin Panel" ? "Admin access required" : `${lockedPage} is an Elite feature`} description={lockedPage === "Admin Panel" ? "Switch to Admin in the preview access menu to view administrative tools." : "This section is included with the Elite preview plan. Choose a plan to review membership details."} onClose={() => setLockedPage(null)} onUpgrade={() => { setLockedPage(null); setActive("Membership"); }} />}
    </div>
  );
}
