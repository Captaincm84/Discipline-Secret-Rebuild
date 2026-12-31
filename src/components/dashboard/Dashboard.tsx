import {Fragment} from "react";
import {useJournalHintSettings} from "@/lib/journal-hint-settings";
import { useDashboardPage } from "@/lib/page-navigation";
import {useEventReminderPreference} from "@/lib/notification-preferences";
import {recentTradingNotices,isTradingNotice,noticeTime,tasksDueNow} from "@/lib/notification-feed";
import {useTrackerAccess} from "@/lib/tracker-access";
import {noticeAccountScope,readAccountNotices,type AccountNotice} from "@/lib/account-notices";
import {useDemo,DemoBoundary,demoDate} from "@/lib/demo";
import {isPriorityTradeAlert,playTradeAlertSound,unlockTradeAlertSound} from "@/lib/trade-alerts";
import { DailyProgress } from "@/components/todo/DailyProgress";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { BrandLogo } from "@/components/BrandLogo";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Pie, PieChart, Cell } from "recharts";
import {
  LayoutDashboard, NotebookPen, LineChart, CandlestickChart, Newspaper, ListTodo, Users, PlaySquare,
  BookOpen, PenSquare, Settings, HelpCircle, Crown, ArrowRight, Calendar, ChevronDown, Bell, User, Coins, Wallet,
  TrendingDown, BarChart, ArrowLeftRight, Layers, Sigma, Trophy, Info, ArrowDownRight, TrendingUp, CalendarDays,
  Activity, ChevronRight, CheckCircle2, Circle, Check, Menu, X, Landmark, Building2, Rocket, ShieldCheck, LogIn, LogOut, Wind, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ranges, type Range, type Priority } from "./data";
import { useAccess, type MembershipPlan } from "@/components/access/AccessContext";
import { LockedFeature } from "@/components/access/LockedFeature";
import { isSupabaseConfigured, supabaseAuth } from "@/lib/supabase";
import { JOURNAL_CHANGED_EVENT, TODO_CHANGED_EVENT, localDateKey } from "@/lib/journal-store";
import { getJournalDayKey, useJournalReport } from "@/lib/journal-report";
import { tradingBehaviour } from "@/lib/trading-behaviour";
import { LatestNews } from "@/components/news/News";
import {DailyQuotes} from "@/components/DailyQuotes";
import { usePaperMarks } from "@/lib/paper-marks";
import { paperAccountSummary, paperAccountCash } from "@/lib/paper-account";

const navMain: [string, LucideIcon][] = [
  ["Dashboard", LayoutDashboard], ["Journal", NotebookPen], ["Charts", CandlestickChart], ["Watchlist", Layers], ["Analytics", LineChart], ["AI Analysis", Layers],
  ["News", Newspaper], ["Papertrading", CandlestickChart], ["Daily Tracker", ListTodo], ["Mind Reset", Wind],
];
const navMore: [string, LucideIcon][] = [
  ["Membership", Crown], ["Tutorials", PlaySquare], ["E-Book Store", BookOpen], ["Blog", PenSquare],
  ["Settings", Settings], ["Help & Support", HelpCircle], ["Admin Dashboard", ShieldCheck],
];

const fmt = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(2);

function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("min-w-0 rounded-lg border border-border bg-card p-4", className)}>{children}</section>;
}

function Sidebar({ active, onSelect, open, onClose, isAdmin, plan, accessReady }: { active: string; onSelect: (s: string) => void; open: boolean; onClose: () => void; isAdmin: boolean; plan: MembershipPlan; accessReady: boolean }) {
  useEffect(() => {
    if (!open || window.matchMedia("(min-width: 1024px)").matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);
  const item = ([label, Icon]: [string, LucideIcon]) => (
    <button key={label} onClick={() => { onSelect(label); onClose(); }} aria-current={active === label ? "page" : undefined}
      className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
        active === label ? "bg-primary text-primary-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent", label === "Membership" && "border border-warning")}>
      <Icon className="size-5 shrink-0" strokeWidth={1.75} />{label}
    </button>
  );
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-background/70 lg:hidden" onClick={onClose} />}
      <aside className={cn("fixed inset-y-0 left-0 z-40 flex h-dvh max-h-dvh w-60 overflow-hidden flex-col border-r border-sidebar-border bg-sidebar p-3 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full")}>
        <div className="mb-4 flex shrink-0 items-center justify-between px-2 py-2">
          <BrandLogo className="sidebar-brand"/>
          <button className="lg:hidden" onClick={onClose} aria-label="Close menu"><X className="size-5" /></button>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain touch-pan-y"><button onClick={()=>{window.dispatchEvent(new Event("discipline-public-home"));onClose();}} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent"><ArrowLeftRight className="size-5"/>Home</button>
          {navMain.map(item)}
          <div className="my-2 border-t border-sidebar-border" />
          {navMore.filter(([label]) => label !== "Admin Dashboard" || isAdmin).map(row=><Fragment key={row[0]}>{item(row)}{row[0]==="Help & Support"&&<button disabled={!supabaseAuth.readSession()} onClick={()=>{onClose();void supabaseAuth.signOut();}} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent disabled:opacity-40"><LogOut className="size-5"/>Logout</button>}</Fragment>)}
        </nav>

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

type DashboardPage = "Dashboard" | "Journal" | "Analytics" | "Charts" | "Watchlist" | "Papertrading" | "AI Analysis" | "News" | "Daily Tracker" | "Mind Reset" | "Membership" | "Tutorials" | "E-Book Store" | "Blog" | "Settings" | "Help & Support" | "Admin Dashboard";

export function Dashboard({ renderPage }: { renderPage: (active: DashboardPage, onNavigate: (page: DashboardPage) => void) => ReactNode }) {
  const {demo,setDemo}=useDemo();
  const tracker=useTrackerAccess();
  const [active, setActive] = useDashboardPage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [range, setRange] = useState<Range>("30");
  const [rangeOpen, setRangeOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [demoAttempt,setDemoAttempt]=useState(0);
  useEffect(()=>{if(!demo){setDemoAttempt(0);return;}const warn=()=>{setDemoAttempt(Date.now());setNotifOpen(true);setProfileOpen(false);setRangeOpen(false);};window.addEventListener("discipline-demo-readonly",warn);return()=>window.removeEventListener("discipline-demo-readonly",warn);},[demo]);
  const [readNotices,setReadNotices]=useState<Set<string>>(()=>new Set());
  const workspace = useAccountWorkspace();
  const journalReport = useJournalReport();
  const activeNoticeAccount=journalReport.source==="mt5"?(journalReport.selectedAccountId||journalReport.mt5Account?.id||""):"";
  const notificationScope=noticeAccountScope(supabaseAuth.readSession()?.user.id||"local",journalReport.source,activeNoticeAccount,demo);
  const noticeAccountReady=journalReport.source==="manual"||Boolean(journalReport.mt5Account&&(!journalReport.selectedAccountId||journalReport.selectedAccountId===journalReport.mt5Account.id));
  const paperSummary = paperAccountSummary(workspace.data.paperLedgers, demo?demoDate():localDateKey());
  const paperMarks = usePaperMarks(workspace.data.paperLedgers);
  const paperEquity = paperAccountCash(workspace.data.paperLedgers,paperSummary.venue) + paperMarks.positions.filter(p=>p.key.startsWith(paperSummary.venue+":")).reduce((sum,p)=>sum+p.ledger.units*p.mark,0);
  const {key:eventAlertKey,enabled:eventAlertsEnabled}=useEventReminderPreference(notificationScope);
  const [noticeNow,setNoticeNow]=useState(Date.now());
  useEffect(()=>{const tick=()=>setNoticeNow(Date.now());const timer=window.setInterval(tick,15000);window.addEventListener("focus",tick);return()=>{window.clearInterval(timer);window.removeEventListener("focus",tick);};},[]);
  const tasks = (workspace.data.tasks || []) as HomeTask[];
  const [journalVersion, setJournalVersion] = useState(0);
  const [lockedPage, setLockedPage] = useState<DashboardPage | null>(null);
  const { plan, role, isAdmin, setPlan, setRole, isPreview, isAccessReady } = useAccess();
  const [profileOpen, setProfileOpen] = useState(false);
  useEffect(()=>{setMenuOpen(false);setProfileOpen(false);setNotifOpen(false);setRangeOpen(false);},[active]);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-dashboard-popup]")) return;
      setProfileOpen(false); setNotifOpen(false); setRangeOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setProfileOpen(false); setNotifOpen(false); setRangeOpen(false); }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, []);
  const [signedIn, setSignedIn] = useState(() => !!supabaseAuth.readSession());
  useEffect(() => { const update = () => setSignedIn(!!supabaseAuth.readSession()); window.addEventListener("discipline-auth-changed", update); window.addEventListener("storage", update); return () => { window.removeEventListener("discipline-auth-changed", update); window.removeEventListener("storage", update); }; }, []);
  useEffect(() => { if (isAccessReady && active === "Admin Dashboard" && !isAdmin) setActive("Dashboard"); }, [active, isAdmin, isAccessReady, setActive]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const hintSettings=useJournalHintSettings();
  const noticeBehaviour=tradingBehaviour((noticeAccountReady?journalReport.entries:[]).filter(entry=>!entry.isSample),journalReport.source,hintSettings.rules);
  const candidates:AccountNotice[]=[];
  const entryTime=(entry:typeof journalReport.entries[number])=>{const raw=Date.parse(entry.closedAt||entry.openedAt||"");return Number.isFinite(raw)?raw:noticeTime(entry.date,entry.trade.exitTime||entry.trade.time);};
  if(!demo&&noticeAccountReady){
   for(const g of noticeBehaviour.sessions){
    const base="account:"+notificationScope+":"+g.day+":"+g.session;
    const at=Math.max(...journalReport.entries.filter(e=>g.ids.includes(e.trade.id)).map(entryTime));
    if(hintSettings.rules.overtrading.enabled&&g.trades>=hintSettings.rules.overtrading.count&&g.ids.some(id=>noticeBehaviour.overtrading.has(id)))candidates.push({scope:notificationScope,id:base+":trades:"+g.trades,title:`Overtrading warning: ${g.session}`,sub:`${g.trades} entries in this session (warning at ${hintSettings.rules.overtrading.count})`,ago:g.day,tone:"text-warning",at});
    if(g.losses>=3)candidates.push({scope:notificationScope,id:base+":loss:"+g.losses+":"+g.loss,title:"High losses",sub:`${g.session}: ${g.losses} losing trades · ${(-Math.abs(g.loss)).toFixed(2)} gross loss`,ago:g.day,tone:"text-loss",at});
   }
   for(const entry of journalReport.entries.filter(e=>!e.isSample&&noticeBehaviour.rapidOvertrading.has(e.trade.id)&&!noticeBehaviour.sessions.some(g=>g.ids.includes(e.trade.id))))candidates.push({scope:notificationScope,id:"rapid-overtrading:"+notificationScope+":"+entry.trade.id,title:`Overtrading warning: ${hintSettings.rules.overtrading.minutes} minutes`,sub:`${entry.trade.symbol} · ${hintSettings.rules.overtrading.count} or later entry in a rolling ${hintSettings.rules.overtrading.minutes}-minute window.`,ago:entry.date,tone:"text-warning",at:entryTime(entry)});
   for(const entry of journalReport.entries.filter(e=>!e.isSample&&noticeBehaviour.qtyExceed.has(e.trade.id)))candidates.push({scope:notificationScope,id:"quantity:"+notificationScope+":"+entry.trade.id,title:"QTY Exceed review",sub:`${entry.trade.symbol} · Quantity ${entry.trade.qty} exceeds the latest reduced quantity baseline for this symbol and trading day; this trade matches your saved result filters.`,ago:entry.date,tone:"text-loss",at:entryTime(entry)});
  }
  const noticeStoreKey="smm:account-notices:v2:"+encodeURIComponent(notificationScope);
  const [noticeCache,setNoticeCache]=useState<Record<string,AccountNotice[]>>({});
  const loadNotices=()=>{try{return readAccountNotices(localStorage.getItem(noticeStoreKey),notificationScope);}catch{return [];}};
  const triggeredNotices=noticeCache[notificationScope]??loadNotices();
  useEffect(()=>{const current=noticeCache[notificationScope];if(!current||demo)return;try{localStorage.setItem(noticeStoreKey,JSON.stringify(current));}catch{}},[noticeCache,noticeStoreKey,notificationScope,demo]);
  useEffect(()=>{setNotifOpen(false);},[notificationScope]);
  const tradingNotices=recentTradingNotices([...candidates,...(!demo?triggeredNotices:[])],notificationScope);
  const taskNotices:AccountNotice[]=demo||!tracker.allowed?[]:tasksDueNow(tasks,noticeNow).map(task=>({scope:notificationScope,id:"task:"+task.id+":"+task.date+":"+task.time,title:"Task reminder",sub:task.title+" · "+task.time,ago:"Now",tone:"text-info",at:noticeTime(task.date,task.time)}));
  const notices=[...(demo&&demoAttempt?[{scope:notificationScope,id:"demo-readonly:"+demoAttempt,title:"Demo is read-only",sub:"Turn off Demo mode to add or change your own data. Your real account data stays separate.",ago:"Now",tone:"text-warning",at:demoAttempt}]:[]),...taskNotices,...tradingNotices];
  const seenNoticeIds=useRef<Set<string>|null>(null);
  const seenNoticeScope=useRef("");
  const currentNoticeIds=notices.map(n=>n.id).join("|");
  useEffect(()=>{
    const scope=notificationScope;
    if(scope!==seenNoticeScope.current){seenNoticeScope.current=scope;seenNoticeIds.current=null;}
    if(demo){seenNoticeIds.current=null;return;}
    if(journalReport.loading || !noticeAccountReady)return;
    const next=new Set(notices.filter(n=>!n.id.startsWith("sample")&&isPriorityTradeAlert(n.title)&&n.ago===getJournalDayKey(new Date(),journalReport.resetTime)).map(n=>n.id));
    if(seenNoticeIds.current && [...next].some(id=>!seenNoticeIds.current!.has(id))) {setNotifOpen(true);setProfileOpen(false);setRangeOpen(false);playTradeAlertSound();}
    seenNoticeIds.current=next;
  },[currentNoticeIds,demo,journalReport.loading,journalReport.source,journalReport.mt5Account?.id,notificationScope,noticeAccountReady]);
  useEffect(()=>{
    const receive=(event:Event)=>{const detail=(event as CustomEvent<{id:string;title:string;message:string;scope?:string;accountId?:string}>).detail;if(!detail?.id||demo)return;
      if(detail.title==="Task reminder"){setNoticeNow(Date.now());return;}
      if(!isTradingNotice(detail.title))return;
      if(detail.scope&&detail.scope!==notificationScope || detail.accountId&&detail.accountId!==activeNoticeAccount)return;
      if(isPriorityTradeAlert(detail.title)&&!detail.scope&&!detail.accountId)return;
      const id=notificationScope+":"+detail.id;
      setNoticeCache(cache=>({...cache,[notificationScope]:[{scope:notificationScope,id,title:detail.title,sub:detail.message,ago:new Date().toLocaleString(),tone:"text-warning",at:Date.now()},...(cache[notificationScope]??loadNotices()).filter(n=>n.id!==id)].slice(0,30)}));
      // The notice-ID effect handles derived warnings; incoming priority events alert here.
      if(isPriorityTradeAlert(detail.title)){setNotifOpen(true);setProfileOpen(false);setRangeOpen(false);playTradeAlertSound();}
    };
    window.addEventListener("discipline-alert",receive);
    return()=>window.removeEventListener("discipline-alert",receive);
  },[demo,notificationScope,activeNoticeAccount,noticeStoreKey]);
  const unread=notices.filter(n=>!readNotices.has(n.id)).length;

  useEffect(()=>{
    if (!eventAlertsEnabled || demo) return;
    const checkEvents=()=>{
      const now=Date.now(), soon=15*60000;
      const due=(workspace.data.marketEvents || []).filter(event=>{
        const time=Date.parse(event.time);
        return event.impact==="High" && Number.isFinite(time) && time>=now && time-now<=soon;
      });
      let sent:string[]=[];
      try { const parsed=JSON.parse(localStorage.getItem(eventAlertKey+":sent")||"[]"); if(Array.isArray(parsed))sent=parsed.filter((id):id is string=>typeof id==="string"); } catch {}
      for(const event of due) {
        const key=event.id+":"+event.time;
        if(sent.includes(key))continue;
        window.dispatchEvent(new CustomEvent("discipline-alert",{detail:{id:"event:"+key,title:"High-impact market event",message:event.title+" · "+new Date(event.time).toLocaleString(),scope:notificationScope}}));
        try {
          sent.push(key);
        } catch {}
      }
      try { localStorage.setItem(eventAlertKey+":sent",JSON.stringify(sent.slice(-200))); } catch {}
    };
    checkEvents();
    const timer=window.setInterval(checkEvents,30000);
    return ()=>window.clearInterval(timer);
  },[eventAlertsEnabled,eventAlertKey,workspace.data.marketEvents,demo,notificationScope]);


  useEffect(() => {
    const refresh = () => { setJournalVersion((n) => n + 1);  };
    const goHome = () => setActive("Dashboard");
    window.addEventListener(JOURNAL_CHANGED_EVENT, refresh);
    window.addEventListener(TODO_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("discipline-go-home", goHome);
    return () => { window.removeEventListener(JOURNAL_CHANGED_EVENT, refresh); window.removeEventListener(TODO_CHANGED_EVENT, refresh); window.removeEventListener("storage", refresh); window.removeEventListener("discipline-go-home", goHome); };
  }, []);

  const todayKey = demo?demoDate():getJournalDayKey(new Date(), journalReport.resetTime);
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
  const balanceCurrency=journalReport.source==="mt5"?(journalReport.currency||"USD"):"USD";
  const currentBalance = journalReport.source === "mt5" ? journalReport.currentBalance : initialBalance === null ? null : initialBalance + journalPnl;
  const formatAccountBalance = (value: number | null) => value === null ? "—" : value.toLocaleString("en-US", {minimumFractionDigits:2,maximumFractionDigits:2});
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
  const recentJournalTrades = [...allJournalRows].reverse().slice(0, 5).map((row,index) => ({ id:index+1,date:`${row.date} · ${row.time || ""}`,symbol:row.symbol || "—",type:row.side,entry:row.entry || "—",exit:row.exitPrice || row.exit || "—",qty:row.qty || "—",pnl:Number(row.profit)||0,reason:row.reason || row.exit || "—" }));  const plannerDate = demo?demoDate():localDateKey();
  const shownTasks = tasks.filter((task) => task.date === plannerDate);
  const bestTrade = allJournalRows.length ? allJournalRows.reduce((best, row) => row.profit > best.profit ? row : best) : null;
  const worstTrade = allJournalRows.length ? allJournalRows.reduce((worst, row) => row.profit < worst.profit ? row : worst) : null;
  const done = shownTasks.filter((task) => task.done).length;
  const pct = shownTasks.length ? Math.round((done / shownTasks.length) * 100) : 0;
  void journalVersion;

  const selectPage = (page: string) => {
    if (!isAdmin && page === "Admin Dashboard") { setLockedPage("Admin Dashboard"); return; }
    if (!isAdmin && ["Tutorials","AI Analysis"].includes(page) && plan !== "Elite") { setLockedPage(page as DashboardPage); return; }
    setActive(page);
  };

  useEffect(()=>{
    if(!demo&&isAccessReady&&!isAdmin&&plan!=="Elite"&&["Tutorials","AI Analysis"].includes(active)){setLockedPage(active as DashboardPage);setActive("Dashboard");}
  },[demo,isAccessReady,isAdmin,plan,active]);
  const chartData = equityLine;
  const donut = [{ v: winners.length }, { v: losers.length }];
  const excludedGutterPages = ["Journal", "Tutorials", "Blog", "E-Book Store", "Mind Reset"];
  const pageGutter = excludedGutterPages.includes(active) ? "p-4 lg:p-6" : "p-4 lg:px-10 xl:px-[72px] lg:py-6";
  const headerGutter = excludedGutterPages.includes(active) ? "lg:px-6" : "lg:px-10 xl:px-[72px]";

  const showAccountSelector=(active==="Dashboard"||active==="Analytics")&&journalReport.source==="mt5";
  const accountSelector=<select aria-label="MT5 account" value={journalReport.selectedAccountId} onChange={e=>journalReport.selectMt5Account(e.target.value)} className="max-w-[230px] truncate rounded-md border border-border bg-card px-3 py-1.5 text-xs"><option value="">Auto (latest synced)</option>{journalReport.mt5Accounts.map(a=><option value={a.id} key={a.id}>{a.mt5_login} · {a.mt5_server}</option>)}</select>;
  const rangePicker=<div className="header-range relative" data-dashboard-popup>
              <button onClick={() => { setRangeOpen(!rangeOpen); setNotifOpen(false); setProfileOpen(false); }}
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
            </div>;

  return (
    <div onPointerDownCapture={unlockTradeAlertSound} onKeyDownCapture={unlockTradeAlertSound} className="flex min-h-screen w-full bg-background text-foreground">
      <Sidebar accessReady={isAccessReady} plan={plan} isAdmin={isAdmin} active={active} onSelect={selectPage} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="min-w-0 flex-1">
        <header className={`app-header sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur ${headerGutter}`}>
          <div className="header-leading flex items-center gap-2">
            <button className="rounded-md p-2 hover:bg-card lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu className="size-5" /></button>
            <label className="header-demo-toggle flex shrink-0 items-center gap-2 text-xs font-medium"><button role="switch" aria-checked={demo} aria-label="Demo mode" onClick={()=>{setNotifOpen(false);setDemo(!demo);}} className={cn("relative h-5 w-9 rounded-full transition-colors",demo?"bg-primary":"bg-muted-foreground/40")}><span className={cn("absolute top-0.5 size-4 rounded-full bg-white transition-transform",demo?"left-4.5":"left-0.5")}/></button><span className={demo?"demo-title-active text-info":undefined}>Demo</span></label>{active==="Journal"&&<button onClick={()=>window.dispatchEvent(new Event("discipline-journal-export"))} className="hidden shrink-0 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-card sm:inline-flex">Export CSV</button>}
            {isPreview && !demo && <><label className="sr-only" htmlFor="access-preview">Preview access</label><select id="access-preview" aria-label="Preview access · frontend only" value={role === "Admin" ? "Admin" : plan} onChange={(event) => { const value = event.target.value; if (value === "Admin") setRole("Admin"); else { setRole("Member"); setPlan(value as MembershipPlan); } }} className="max-w-[130px] rounded-md border border-input bg-card px-2 py-2 text-xs font-medium text-foreground outline-none focus:ring-1 focus:ring-primary sm:max-w-none"><option value="Free">Preview · Free</option><option value="Pro">Preview · Pro</option><option value="Elite">Preview · Elite</option><option value="Admin">Preview · Admin</option></select></>}
            {showAccountSelector&&<div className="desktop-account-selector hidden min-w-0 text-xs sm:block">{accountSelector}</div>}
          </div>
          <div className="header-actions flex items-center gap-2"><DailyQuotes/><span className={cn("hidden items-center gap-1 rounded-md border bg-card px-2 py-1.5 text-xs font-medium sm:inline-flex",plan==="Elite"?"border-warning text-warning":"border-border")}><Crown className={cn("size-4",plan==="Elite"?"text-warning":plan==="Free"?"text-muted-foreground":"text-info")}/>{demo?"Demo · Read only":plan}</span>
            {active === "Dashboard" && <div className="desktop-range-control hidden sm:block">{rangePicker}</div>}
            <div className="relative" data-dashboard-popup>
              <button aria-label="Notifications" onClick={() => { setNotifOpen(!notifOpen); setRangeOpen(false); setProfileOpen(false); }}
                className="relative rounded-full p-2 hover:bg-card">
                <Bell className="size-5" />
                {unread > 0 && <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-loss text-[10px] font-semibold">{unread}</span>}
              </button>
              {notifOpen && (
                <div className={cn("fixed right-3 top-14 mt-1 w-[min(340px,calc(100vw-1.5rem))] max-h-[65vh] overflow-y-auto rounded-md border bg-popover shadow-lg sm:absolute sm:right-0 sm:top-auto sm:w-[340px]",demo&&demoAttempt?"border-warning ring-2 ring-warning/30":"border-border")}>
                  <div className="flex items-center justify-between border-b border-border px-3 py-2">
                    <span className="text-sm font-semibold">Notifications</span>
                    <button className="text-xs text-primary hover:underline" onClick={() => setReadNotices(new Set(notices.map(n=>n.id)))}>Mark all as read</button>
                  </div>
                  <div className="border-b border-border px-3 py-2">
                    <p className="mb-2 text-xs font-medium text-info">{demo?"Demo sample":journalReport.source==="manual"?"Manual journal":journalReport.mt5Account?`${journalReport.mt5Account.mt5_login} · ${journalReport.mt5Account.mt5_server}`:"Selected broker account"}</p>

                  </div>
                  {!notices.length&&<p className="p-3 text-xs text-muted-foreground">No notifications for this account.</p>}{notices.map(n => (
                    <div key={n.id} className="flex gap-2 border-b border-border px-3 py-2 last:border-0">
                      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", !readNotices.has(n.id) ? "bg-primary" : "bg-transparent")} />
                      <div className="min-w-0 flex-1"><p className={cn("text-sm font-medium",n.tone)}>{n.title}</p><p className="text-xs text-muted-foreground">{n.sub}</p></div>
                      <span className="text-xs text-muted-foreground">{n.ago}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="relative" data-dashboard-popup>
              <button aria-label="Profile" aria-haspopup="menu" aria-expanded={profileOpen} onClick={() => { setProfileOpen(open => !open); setNotifOpen(false); setRangeOpen(false); }} className="rounded-full bg-card p-2 hover:bg-surface-alt"><User className="size-5" /></button>
              {profileOpen && <div role="menu" className="absolute right-0 mt-2 w-44 rounded-lg border border-border bg-popover p-1.5 shadow-xl">
                {signedIn && <><button role="menuitem" onClick={()=>{setProfileOpen(false);selectPage("Settings");}} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-alt"><Settings className="size-4"/>Settings</button><button role="menuitem" onClick={()=>{setProfileOpen(false);selectPage("Help & Support");}} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-alt"><HelpCircle className="size-4"/>Help &amp; Support</button></>}
                {!signedIn && <button role="menuitem" disabled={signedIn} onClick={() => { if (signedIn) return; setProfileOpen(false); if (isPreview) { setAuthMessage(""); setAuthModalOpen(true); } else window.dispatchEvent(new CustomEvent("discipline-open-auth", { detail: { mode: "signup" } })); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"><LogIn className="size-4 text-info"/>Sign up</button>}
                <button role="menuitem" disabled={signedIn} onClick={async () => { if (signedIn) return; setProfileOpen(false); if (!isSupabaseConfigured) { setAuthMessage("Supabase keys are required before Google login can start."); setAuthModalOpen(true); return; } try { await supabaseAuth.signInWithGoogle(); } catch (error) { setAuthMessage(error instanceof Error ? error.message : "Google login failed."); setAuthModalOpen(true); } }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"><span className="w-4 text-center font-bold">G</span>Login</button>
                <button role="menuitem" disabled={!signedIn} onClick={() => { setProfileOpen(false); void supabaseAuth.signOut(); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-alt disabled:cursor-not-allowed disabled:opacity-40"><LogOut className="size-4"/>Logout</button>
              </div>}
            </div>
          </div>
        </header>
        {showAccountSelector&&<div className="mobile-account-selector flex justify-center border-b border-border bg-background px-4 py-3 sm:hidden">{accountSelector}</div>}
        {demo&&<p role="status" className="border-b border-primary/25 bg-primary/10 px-4 py-2 text-xs text-info">Demo · October–December 2026 sample data (read only). All member features are unlocked for preview; your account is unchanged.</p>}

        {active === "Dashboard" ? (
        <main key={demo?"demo":"live"} className="dashboard-overview space-y-4 p-4 lg:px-12 xl:px-[84px] lg:py-5"><DemoBoundary>
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Papertrading P&amp;L</h2>
              <button onClick={()=>selectPage("Papertrading")} className="text-sm font-medium text-primary">Open <ArrowRight className="inline size-4"/></button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi icon={Coins} label="Today's P&L" value={fmt(paperSummary.todayPnl)} tone={paperSummary.todayPnl < 0 ? "loss" : paperSummary.todayPnl > 0 ? "profit" : undefined}/>
              <Kpi icon={TrendingUp} label="Total P&L" value={fmt(paperSummary.totalPnl)} tone={paperSummary.totalPnl < 0 ? "loss" : paperSummary.totalPnl > 0 ? "profit" : undefined}/>
              <Kpi icon={ArrowLeftRight} label="Total Trades" value={String(paperSummary.closedTrades)}/>
              <Kpi icon={Wallet} label="Account equity" value={formatAccountBalance(paperEquity)}/>
            </div>
          </section>
          <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Broker accounts</h2><div className="sm:hidden">{rangePicker}</div></div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-8">
            <Kpi icon={Coins} label={`Initial Balance (${balanceCurrency})`} value={formatAccountBalance(initialBalance)} />
            <Kpi icon={Wallet} label={`Current Balance (${balanceCurrency})`} value={formatAccountBalance(currentBalance)} />
            <Kpi icon={BarChart} label="P&L (Overall)" value={allJournalRows.length ? fmt(journalPnl) : "—"} tone={journalPnl < 0 ? "loss" : journalPnl > 0 ? "profit" : undefined} />
            <Kpi icon={ArrowLeftRight} label="Trades (Today)" value={String(dailyRows.length)} />
            <Kpi icon={TrendingUp} label="Today's P&L" value={fmt(todayPnl)} tone={todayPnl < 0 ? "loss" : todayPnl > 0 ? "profit" : undefined} />
            <Kpi icon={TrendingUp} label="Profit in %" value={initialBalance && initialBalance > 0 ? `${(journalPnl / initialBalance * 100).toFixed(2)}%` : "—"} tone={journalPnl < 0 ? "loss" : "profit"} />
            <Kpi icon={Sigma} label="Profit Factor" value={profitFactor === null ? "—" : Number.isFinite(profitFactor) ? profitFactor.toFixed(2) : "∞"} />
            <Kpi icon={Trophy} label="Win Rate" value={allJournalRows.length ? `${(winners.length / allJournalRows.length * 100).toFixed(1)}%` : "—"} tone={allJournalRows.length ? "profit" : undefined} />
          </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-[1.3fr_1fr_0.9fr]">
            <Card className="lg:col-span-2 2xl:col-span-1">
              <h2 className="flex items-center gap-2 text-base font-semibold">Account Equity <Info className="size-4 text-muted-foreground" /></h2>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <span className="text-3xl font-semibold tabular-nums">{formatAccountBalance(currentBalance)}</span>
                {allJournalRows.length > 0 && <span className={cn("flex items-center gap-1 rounded px-2 py-0.5 text-sm font-medium", journalPnl < 0 ? "bg-loss/20 text-loss" : "bg-profit/20 text-profit")}>{journalPnl < 0 ? <ArrowDownRight className="size-4"/> : <TrendingUp className="size-4"/>}{fmt(journalPnl)}</span>}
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
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold">Trade Performance</h2><span className="trading-days-badge">Trading Days: {new Set(allJournalRows.map(row=>row.date)).size}</span></div>
              <div className="mt-2 grid grid-cols-1 items-center gap-4 sm:grid-cols-[auto_1fr]">
                <div className="relative mx-auto size-36">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={donut} dataKey="v" innerRadius="72%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
                      <Cell fill="var(--profit)" /><Cell fill="var(--loss)" /></Pie></PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-semibold">{allJournalRows.length}</span><span className="text-xs text-muted-foreground">Trades</span></div>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-profit" />Win Trades</span><b className="text-profit">{winners.length}</b></div>
                  <div className="flex justify-between"><span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-loss" />Loss Trades</span><b className="text-loss">{losers.length}</b></div>
                  <div className="flex justify-between border-t border-border pt-2 text-xs"><span>Gross Profit · all trades</span><b className="text-profit">{fmt(grossProfit)}</b></div>
                  <div className="flex justify-between text-xs"><span>Gross Loss · all trades</span><b className="text-loss">{fmt(-grossLoss)}</b></div>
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
                  [Coins, "Gross Profit", fmt(grossProfit), "text-profit"], [Wallet, "Gross Loss", fmt(-grossLoss), "text-loss"],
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
                  {["#", "Date & Time", "Symbol", "Type", "Entry Price", "Exit Price", "Qty", "P&L", "Reason"].map((h, i) => (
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
            <Card className="dashboard-preview-card">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2"><h2 className="flex items-center gap-2 text-base font-semibold"><Newspaper className="size-5 text-info" />Latest News</h2></div>
                <button onClick={() => setActive("News")} className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">View All <ArrowRight className="size-4" /></button>
              </div>
              <LatestNews />
            </Card>

            <Card className="dashboard-preview-card">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold"><CheckCircle2 className="size-5 text-profit" />My Tasks</h2>
                <button onClick={() => setActive("Daily Tracker")} className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">View All <ArrowRight className="size-4" /></button>
              </div>
              <div className="mt-3">
                <DailyProgress tasksDone={done} tasksTotal={shownTasks.length} water={workspace.data.water?.[plannerDate]?.count || 0} waterGoal={workspace.data.water?.[plannerDate]?.goal || 8} exercise={workspace.data.exercise?.[plannerDate] || 0}/>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{!demo&&plan==="Free"&&!tracker.access?.paid&&<button onClick={()=>setActive("Daily Tracker")} className="mb-2 block text-info">{tracker.access?.startedAt&&!tracker.allowed?"5-day free trial ended · View tracker":"Daily Tracker · 5-day free trial"}</button>}{shownTasks.length ? `${done} of ${shownTasks.length} tasks completed` : "No tasks yet"}</p>
              <ul className="mt-2">
                {shownTasks.slice(0, 3).map((t) => (
                  <li key={t.id} className="flex items-center gap-3 rounded-md px-1 py-1.5 hover:bg-surface-alt/40">
                    <button disabled={demo||!tracker.allowed} role="checkbox" aria-checked={t.done} aria-label={t.title}
                      onClick={() => workspace.update({ tasks: tasks.map(x => x.id === t.id ? { ...x, done: !x.done } : x) })}>
                      {t.done ? <CheckCircle2 className="size-5 text-profit" /> : <Circle className="size-5 text-muted-foreground" />}
                    </button>
                    <span className={cn("min-w-0 flex-1 truncate text-sm", t.done && "text-muted-foreground line-through")}>{t.title}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", prioClass[t.priority] || prioClass.Medium)}>{t.priority || "Medium"}</span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </li>))}{!isPreview && !shownTasks.length && <li className="py-5 text-center text-xs text-muted-foreground">Your tasks will appear here.</li>}
              </ul>
            </Card>
          </div>
        </DemoBoundary></main>
        ) : (
          <main key={demo?"demo":"live"} className={`space-y-4 ${pageGutter}`}><DemoBoundary>{["Admin Dashboard","Tutorials","AI Analysis"].includes(active)&&!isAccessReady?<p role="status" className="text-sm text-muted-foreground">Checking access…</p>:active === "Admin Dashboard" && !isAdmin ? null : renderPage(active as DashboardPage, (page) => selectPage(page))}</DemoBoundary></main>
        )}
      </div>
      {authModalOpen && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4"><section role="dialog" aria-modal="true" aria-labelledby="profile-login-title" className="w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 id="profile-login-title" className="text-lg font-semibold">Sign in</h2><button aria-label="Close sign in" onClick={()=>setAuthModalOpen(false)} className="rounded p-1 text-muted-foreground hover:bg-surface-alt"><X className="size-4"/></button></div><p className="mt-1 text-xs text-muted-foreground">Sign in with Google or email and password.</p><button type="button" disabled className="mt-4 flex w-full items-center justify-center gap-2 rounded-md border border-border px-3 py-2.5 text-sm font-medium opacity-50"><b>G</b>Continue with Google</button><div className="my-3 flex items-center gap-2 text-[10px] uppercase tracking-wide text-muted-foreground"><span className="h-px flex-1 bg-border"/>or email<span className="h-px flex-1 bg-border"/></div><form onSubmit={(event)=>{event.preventDefault();setAuthMessage("Connect Supabase Project URL and public anon key to enable sign in.");}} className="space-y-3"><label className="block space-y-1.5 text-xs font-medium">Email<input type="email" defaultValue="trader@example.com" className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm"/></label><label className="block space-y-1.5 text-xs font-medium">Password<input type="password" defaultValue="ExamplePass123!" className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm"/></label><button className="w-full rounded-md bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground">Sign in with email</button></form><p className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-2.5 text-xs text-warning">Supabase is not connected. These are example values only; authentication is unavailable until project keys are configured.</p>{authMessage&&<p role="status" className="mt-2 text-xs text-info">{authMessage}</p>}</section></div>}
      {lockedPage && <LockedFeature title={lockedPage === "Admin Dashboard" ? "Admin access required" : `${lockedPage} is an Elite feature`} description={lockedPage === "Admin Dashboard" ? "You do not have permission to access administrative tools." : "This section requires an active Elite membership. View plans to upgrade, or turn on Demo for a read-only preview."} onClose={() => setLockedPage(null)} onUpgrade={() => { setLockedPage(null); setActive("Membership"); }} />}
    </div>
  );
}
