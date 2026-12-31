import {useJournalHintSettings} from "@/lib/journal-hint-settings";
import {downloadJournal} from "@/lib/journal-export";
import {LockedFeature} from "@/components/access/LockedFeature";
import {formatJournalPrice} from "@/lib/journal-price";
import {useDemo,demoJournal,demoDate} from "@/lib/demo";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, CircleHelp, Crown, Plus, Trash2, X } from "lucide-react";
import { supabaseAuth } from "@/lib/supabase";
import { tradingBehaviour, QUICK_TRADE_MINUTES, LOSS_RECOVERY_MINUTES, REVENGE_MINUTES, OVERTRADING_MINUTES } from "@/lib/trading-behaviour";
import { cn } from "@/lib/utils";
import { useAccess } from "@/components/access/AccessContext";
import { emptyJournalDay, sampleClearedForUser, dismissSampleForUser, JOURNAL_CHANGED_EVENT, JOURNAL_STORAGE_KEY, readJournalStore, localDateKey, isJournalTradeEntered, type JournalDayData as JournalDay, type JournalTrade as Trade, type JournalStoreData as JournalStore } from "@/lib/journal-store";
import { getJournalDayKey, MT5_INTERVAL_OPTIONS, RESET_TIME_OPTIONS, sessionFromLocalTime, useJournalReport } from "@/lib/journal-report";
import { journalSampleDay as sampleDay, journalSampleTrades as seed } from "@/lib/journal-sample";
import { JOURNAL_OPEN_DATE_KEY } from "@/lib/journal-navigation";

const STORAGE_KEY = JOURNAL_STORAGE_KEY;
const REASON_OPTIONS = ["", "Choch + FVG", "Overbought / Oversold", "LQ Sweep", "Candlestick", "Breakout/ Breakdown", "Pullback", "FIB", "S/R / OB / Level", "EMA B/B"].sort((a,b)=>a.length-b.length||a.localeCompare(b));
const FILTERS = ["All trades", "Wins Only", "Losses Only", "Buy Only", "Sell Only", "Overtrading", "Quick Trading", "Loss Recovery", "Revenge", "Qty Exceed", "Target Hit", "Stop Loss Hit", "Manual Exit"] as const;
type JournalFilter = typeof FILTERS[number];
const TEMPLATE_DATE = "2026-11-27";
const CORRECTION_OPTIONS = ["", "Poor Entry", "Range Entry", "SL Illogical", "SL Shifted", "Quick Trade", "Trailing Stop", "FOMO", "Unnecessary", "No Confirmation", "Greed", "QTY Exceed"].sort((a,b)=>a.length-b.length||a.localeCompare(b));
const correctionAliases: Record<string, string> = {
  "Top Entry": "Poor Entry", "Inbetween Entry": "Poor Entry", "Early Entry": "Poor Entry",
  "In candle Range": "Range Entry", "Short Stoploss": "SL Illogical",
  "Big Stoploss": "SL Illogical", "SL illogical": "SL Illogical", "Unnecessary Trade": "Unnecessary",
  "Trail SL": "Trailing Stop", "Fomo": "FOMO", "Unnecessary": "Unnecessary",
};
function displayCorrection(value: string) { return correctionAliases[value] || value; }

const emptyDay = emptyJournalDay;

function readStore(): JournalStore {
  const stored=readJournalStore();
  const cleared=sampleClearedForUser(supabaseAuth.readSession()?.user.id||"local",stored.samplesCleared);
  if(cleared)return {...stored,samplesCleared:true,days:Object.fromEntries(Object.entries(stored.days).filter(([,d])=>!d.isSample))};
  stored.samplesCleared=false;
  if(Object.values(stored.days).some(d=>d.isSample)) return {...stored,days:Object.fromEntries(Object.entries(stored.days).map(([k,d])=>[k,d.isSample?{...d,strategy:d.strategy||sampleDay().strategy,selectedMistakes:d.selectedMistakes.length?d.selectedMistakes:sampleDay().selectedMistakes,selectedRules:d.selectedRules.length?d.selectedRules:sampleDay().selectedRules,rows:d.rows.map(row=>{const ex=seed.find(r=>r.id===row.id);return ex?{...row,exitTime:row.exitTime||ex.exitTime,exitPrice:row.exitPrice||ex.exitPrice,reason:row.reason||ex.reason,confirmation:row.confirmation||ex.confirmation,correction:row.correction||ex.correction}:row;} )}:d]))};
  let key=TEMPLATE_DATE;
  while(stored.days[key]) {const d=new Date(key+"T12:00:00");d.setDate(d.getDate()-1);key=localDateKey(d);}
  return {...stored,days:{...stored.days,[key]:sampleDay()}};
}

function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: string[]; label: string }) {
  const {demo}=useDemo();
  return <select disabled={demo} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="w-full min-w-24 rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground outline-none focus:ring-1 focus:ring-primary">{value && !options.includes(value) && <option value={value} disabled>{value}{!demo&&" (previous)"}</option>}{options.map((o) => <option key={o} value={o}>{o}</option>)}</select>;
}

function EditableCell({ label, value, onChange, numeric = false, center = false, price = false, compact = false }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean; center?: boolean; price?: boolean; compact?: boolean }) {
  const {demo}=useDemo();
  const [focused,setFocused]=useState(false);
  return <input disabled={demo} aria-label={label} inputMode={numeric ? "decimal" : "text"} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} value={price&&!focused?formatJournalPrice(value):value} onChange={(e) => onChange(e.target.value)} className={cn("w-full min-w-20 rounded border border-transparent bg-transparent px-2 py-1.5 text-xs outline-none focus:border-input focus:bg-background",center && "text-center tabular-nums",compact && "!pb-1")} />;
}

function ImportedLevel({ value, exitPrice, hit, name }: { value: string; exitPrice?: string; hit: boolean; name: string }) {
  if (value && Number(value) > 0) return <span className="block px-2 py-1.5">{formatJournalPrice(value)}</span>;
  if (hit && exitPrice && Number(exitPrice) > 0) return <span title={name + " level unavailable. This is the executed exit price, which may differ from the order level."} className="block px-2 py-1.5 text-xs text-muted-foreground">Fill {formatJournalPrice(exitPrice)}</span>;
  return <span title={name + " level unavailable from the broker"} className="block px-2 py-1.5 text-muted-foreground">-</span>;
}

const blankTrade = (id: number): Trade => ({ id, side: "Buy", symbol: "", time: "", qty: "", entry: "", exitPrice:"", sl: "", tp: "", session: "", profit: 0, reason: "", confirmation: "", correction: "", exit: "" });

export function Journal({ onNavigate }: { onNavigate?: (page: "Membership" | "Settings") => void }) {
  const {demo}=useDemo();
  const [actualStore, setStore] = useState<JournalStore>(readStore);
  const sampleStore=useMemo(demoJournal,[]);
  const store=demo?sampleStore:actualStore;
  const report = useJournalReport();
  const hintSettings=useJournalHintSettings();
  const [date, setDate] = useState(() => {
    try { const requested = sessionStorage.getItem(JOURNAL_OPEN_DATE_KEY); if (requested && /^\d{4}-\d{2}-\d{2}$/.test(requested)) return requested; } catch {}
    if(demo)return demoDate();
    return report.source==="manual" ? Object.keys(store.days).find(k=>store.days[k].isSample)||getJournalDayKey(new Date(), report.resetTime) : getJournalDayKey(new Date(), report.resetTime);
  });
  const previousContext = useRef({ source: report.source, resetTime: report.resetTime });
  useEffect(() => {
    const previous = previousContext.current;
    if ((report.source === "mt5" && previous.source !== "mt5" && store.days[date]?.isSample) ||
      (previous.resetTime !== report.resetTime && date === getJournalDayKey(new Date(), previous.resetTime))) {
      setDate(getJournalDayKey(new Date(), report.resetTime));
    }
    previousContext.current = { source: report.source, resetTime: report.resetTime };
  }, [report.source, report.resetTime, date, store.days]);
  useEffect(() => { try { sessionStorage.removeItem(JOURNAL_OPEN_DATE_KEY); } catch {} }, []);
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 640px)").matches);
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const change = () => { setMobile(media.matches); setOptionsOpen(false); };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const [csvLocked,setCsvLocked]=useState(false);
  const [filter, setFilter] = useState<JournalFilter>("All trades");
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [balancePrompt, setBalancePrompt] = useState(false);
  const [balanceDraft, setBalanceDraft] = useState("");
  const { plan, isAdmin } = useAccess();
  const day = store.days[date] ?? emptyDay();
  const importedRows = report.entries.filter((entry) => entry.date === date).map((entry) => entry.trade);
  const rows = report.source === "manual" ? day.rows : importedRows;
  const behaviour=useMemo(()=>tradingBehaviour(day.isSample && report.source==="manual"?day.rows.filter(isJournalTradeEntered).map(trade=>({date,trade})):report.entries,report.source,hintSettings.rules),[day.isSample,day.rows,date,report.entries,report.source,hintSettings.rules]);
  const visibleRows = rows.filter(row => {
    switch (filter) {
      case "Wins Only": return row.profit > 0;
      case "Losses Only": return row.profit < 0;
      case "Buy Only": return row.side === "Buy";
      case "Sell Only": return row.side === "Sell";
      case "Overtrading": return behaviour.overtrading.has(row.id);
      case "Quick Trading": return behaviour.quick.has(row.id);
      case "Loss Recovery": return behaviour.lossRecovery.has(row.id);
      case "Revenge": return behaviour.revenge.has(row.id);
      case "Qty Exceed": return behaviour.qtyExceed.has(row.id);
      case "Target Hit": case "Stop Loss Hit": case "Manual Exit": return row.exit === filter;
      default: return true;
    }
  });
  const exportCsv=()=>{if(!demo&&!isAdmin&&plan!=="Elite"){setCsvLocked(true);return;}downloadJournal(visibleRows.map(trade=>({date,trade})),date);};
  useEffect(()=>{window.addEventListener("discipline-journal-export",exportCsv);return()=>window.removeEventListener("discipline-journal-export",exportCsv);},[visibleRows,date,plan,isAdmin,demo]);
  const dayWarnings=behaviour.sessions.filter(g=>g.ids.some(id=>rows.some(row=>row.id===id)));
  const allRows = report.entries.map((entry) => entry.trade);
  const todayTotal = useMemo(() => rows.filter(isJournalTradeEntered).reduce((sum, row) => sum + (Number(row.profit) || 0), 0), [rows]);
  const filteredTotal = visibleRows.filter(isJournalTradeEntered).reduce((sum, row) => sum + (Number(row.profit) || 0), 0);
  const allWins = allRows.filter((row) => row.profit > 0).length;
  const allLosses = allRows.filter((row) => row.profit < 0).length;
  const todayWins = rows.filter((row) => row.profit > 0).length;
  const todayLosses = rows.filter((row) => row.profit < 0).length;
  const winRate = allRows.length ? (allWins / allRows.length) * 100 : 0;
  const totalWins = allRows.reduce((sum, row) => sum + Math.max(row.profit, 0), 0);
  const totalLosses = allRows.reduce((sum, row) => sum + Math.abs(Math.min(row.profit, 0)), 0);
  const balanceCurrency=report.source==="mt5"?(report.currency||"USD"):"USD";
  const shownInitial=report.source==="manual"&&day.isSample?Number(day.initialBalance):report.initialBalance;
  const balance = report.source === "mt5" ? report.currentBalance : shownInitial === null ? null : shownInitial + todayTotal;
  useEffect(() => {
    if (report.source === "manual" && day.isSample) {setBalancePrompt(false);return;}
    if (report.source === "mt5" && !report.accountSyncedAt) return;
    if (report.savedInitialBalance === undefined) { setBalanceDraft(report.initialBalance === null ? "" : String(report.initialBalance)); setBalancePrompt(true); }
  }, [report.source, report.accountSyncedAt, report.savedInitialBalance, report.initialBalance, day.isSample]);
  const openBalance = () => { setBalanceDraft(report.initialBalance === null ? "" : String(report.initialBalance)); setBalancePrompt(true); };
  const saveBalance = () => { if (!balanceDraft.trim() || !Number.isFinite(Number(balanceDraft)) || Number(balanceDraft) < 0) return; report.saveInitialBalance(balanceDraft); setBalancePrompt(false); };

  useEffect(() => { if(demo)return; try { localStorage.setItem(STORAGE_KEY, JSON.stringify(actualStore)); window.dispatchEvent(new Event(JOURNAL_CHANGED_EVENT)); } catch { /* Keep the current session usable when storage is unavailable. */ } }, [actualStore,demo]);

  useEffect(() => {
    if (report.source !== "manual") return;
    if (rows.length >= 5) return;
    updateDay((current) => ({ ...current, rows: [...current.rows, ...Array.from({ length: 5 - current.rows.length }, (_, index) => blankTrade(Date.now() + index))] }));
  }, [date, rows.length, report.source]);

  const updateDay = (change: (current: JournalDay) => JournalDay) => !demo && setStore((current) => ({ ...current, days: { ...current.days, [date]: change(current.days[date] ?? emptyDay()) } }));
  const updateRow = (id: number, key: keyof Trade, value: string) => updateDay((current) => ({ ...current, rows: current.rows.map((row) => row.id === id ? { ...row, [key]: key === "profit" ? (value === "" ? 0 : Number(value)) : value } : row) }));
  const changeDate = (step: number) => {
    const next = new Date(`${date}T12:00:00`); next.setDate(next.getDate() + step);
    const y = next.getFullYear(), m = String(next.getMonth() + 1).padStart(2, "0"), d = String(next.getDate()).padStart(2, "0");
    setDate(`${y}-${m}-${d}`);
  };
  const changeResetTime = (value: string) => {
    const wasOnCurrentJournalDay = date === getJournalDayKey(new Date(), report.resetTime);
    const selectedClose = report.source === "mt5" ? report.entries.find(entry => entry.date === date && entry.closedAt)?.closedAt : undefined;
    report.setResetTime(value);
    if (wasOnCurrentJournalDay) setDate(getJournalDayKey(new Date(), value));
    else if (selectedClose) setDate(getJournalDayKey(new Date(selectedClose), value));
  };
  const clearSample = () => setStore((current) => {
    const days = { ...current.days };
    for (const [key, item] of Object.entries(days)) {
      if (!item.isSample) continue;
      const savedRows = item.rows.filter(row => isJournalTradeEntered(row) && !seed.some(sample => sample.id === row.id));
      const hasNotes = !!(item.initialBalance && item.initialBalance !== "5000");
      if (savedRows.length || hasNotes) days[key] = { ...item, rows: savedRows, isSample: false, initialBalance: item.initialBalance === "5000" ? "" : item.initialBalance };
      else delete days[key];
    }
    return { days, samplesCleared: true };
  });
  const clearAll = () => { if(demo)return; dismissSampleForUser(supabaseAuth.readSession()?.user.id||"local"); clearSample(); setClearAllOpen(false); if(day.isSample)setDate(getJournalDayKey(new Date(),report.resetTime)); };
  const addRow = () => updateDay((current) => ({ ...current, rows: [...current.rows, { id: Date.now(), side: "Buy", symbol: "", time: "", qty: "", entry: "", exitPrice:"", sl: "", tp: "", session: "", profit: 0, reason: "", confirmation: "", correction: "", exit: "" }] }));
  const formatMoney = (value: number) => value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatBalance = (value: number | null) => value === null ? "—" : `${report.source === "mt5" && report.currency ? report.currency + " " : ""}${formatMoney(value)}`;

  return <div className="space-y-3">
    <div className="journal-topbar">
    <div className="journal-date-filters flex flex-wrap items-center gap-1.5" aria-label="Journal date and filters">
      <button onClick={() => changeDate(-1)} aria-label="Previous day" className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-card hover:bg-surface-alt"><ArrowLeft className="size-4" /></button>
      <label className="flex h-9 items-center gap-2 rounded-md border border-border bg-card px-2"><CalendarDays className="size-4 text-info" /><input aria-label="Journal date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-full bg-transparent px-1 text-sm text-foreground outline-none" /></label>
      <button onClick={() => changeDate(1)} aria-label="Next day" className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-card hover:bg-surface-alt"><ArrowRight className="size-4" /></button>
      <label className="flex h-9 items-center rounded-md border border-border bg-card px-2 text-xs">
        <select aria-label="Filter journal trades" value={filter} onChange={e => setFilter(e.target.value as JournalFilter)} className="max-w-[145px] bg-transparent font-medium outline-none">
          {FILTERS.map(item => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
    </div>
    {csvLocked&&<LockedFeature title="CSV Export is an Elite feature" description="Choose Elite to download your Journal entries, or try Demo sample exports." onClose={()=>setCsvLocked(false)} onUpgrade={()=>{setCsvLocked(false);onNavigate?.("Membership");}}/>}
    <div className="journal-options">
      {mobile && <button type="button" className="journal-options-summary" aria-expanded={optionsOpen} onClick={() => setOptionsOpen(!optionsOpen)}><span>Journal options</span><ChevronDown className="size-4"/></button>}
    {(!mobile || optionsOpen) && <div className="journal-toolbar flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-start"><div className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5" role="group" aria-label="Journal data source"><button type="button" aria-pressed={report.source === "manual"} onClick={() => {report.setSource("manual");const sample=demo?demoDate():Object.keys(store.days).find(k=>store.days[k].isSample);if(sample)setDate(sample);}} className={cn("inline-flex h-9 items-center whitespace-nowrap rounded-md border border-border px-2.5 text-xs font-medium",report.source === "manual"?"bg-primary text-primary-foreground":"bg-card text-foreground hover:bg-surface-alt")}>Manual Entry</button><details className="relative"><summary className={cn("inline-flex h-9 cursor-pointer list-none items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-xs font-semibold",report.source==="mt5"?"border-primary bg-primary text-primary-foreground":"border-border bg-card text-foreground")}><Crown className="size-3.5"/>Broker Integration</summary><div className="absolute left-0 z-20 mt-1 min-w-44 space-y-1 rounded-md border border-border bg-card p-2 shadow-lg"><button type="button" className="block w-full rounded px-2 py-2 text-left text-xs hover:bg-surface-alt" onClick={e=>{if(plan!=="Elite"&&!isAdmin) onNavigate?.("Membership"); else {report.setSource("mt5");setDate(getJournalDayKey(new Date(),report.resetTime));} e.currentTarget.closest("details")?.removeAttribute("open");}}>Use broker integration</button><button type="button" className="block w-full rounded px-2 py-2 text-left text-xs hover:bg-surface-alt" onClick={()=>{try{localStorage.setItem("discipline.settings.open-tab","Integrations");}catch{}onNavigate?.("Settings");}}>Manage brokers</button></div></details></div>{report.source === "mt5" && <label className="flex h-9 items-center gap-2 rounded-md border border-border bg-card px-2 text-xs"><select aria-label="MT5 account" className="min-w-0 max-w-[180px] bg-transparent font-medium" value={report.selectedAccountId} onChange={event => report.selectMt5Account(event.target.value)}><option value="">Auto (latest synced)</option>{report.mt5Accounts.map(account => <option key={account.id} value={account.id}>{account.mt5_login} · {account.mt5_server}</option>)}</select></label>}</div>
      <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-end">
        <button onClick={exportCsv} className="inline-flex h-9 items-center rounded-md border border-border px-2.5 text-xs font-medium sm:hidden">Export CSV</button>
        <label className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-card px-2 text-xs"><span className="whitespace-nowrap text-muted-foreground">Reset day</span><select aria-label="Trading day reset time" value={report.resetTime} onChange={(event)=>changeResetTime(event.target.value)} className="bg-transparent font-medium text-foreground outline-none">{RESET_TIME_OPTIONS.map((time)=>{const [hour,minute]=time.split(":").map(Number);const label=new Date(2020,0,1,hour,minute).toLocaleTimeString([],{hour:"numeric",minute:"2-digit",hour12:true}).replace(":00","");return <option key={time} value={time}>{label}</option>;})}</select></label>
        {report.source === "mt5" && <label className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-card px-2 text-xs"><span className="text-muted-foreground">Auto sync</span><select aria-label="MT5 automatic refresh interval" value={report.intervalSeconds} onChange={(event) => report.setRefreshInterval(Number(event.target.value))} className="bg-transparent font-medium text-foreground outline-none">{MT5_INTERVAL_OPTIONS.map((seconds) => <option key={seconds} value={seconds}>{seconds} sec</option>)}</select></label>}
        {report.source === "manual" && !store.samplesCleared && <button onClick={() => setClearAllOpen(true)} className="inline-flex h-9 items-center whitespace-nowrap rounded-md border border-warning bg-warning px-2.5 text-xs font-bold text-background shadow-md hover:brightness-110">Clear Sample Data</button>}
      </div>
    </div>}
    </div>
    </div>

    {report.source === "manual" && !store.samplesCleared && <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">{day.isSample?<span className="font-semibold text-warning">Sample journal</span>:<button onClick={()=>{const key=Object.keys(store.days).find(k=>store.days[k].isSample);if(key)setDate(key);}} className="font-semibold text-warning underline">View sample</button>}<button onClick={()=>setDate(demo?demoDate():getJournalDayKey(new Date(),report.resetTime))} className="font-semibold underline">Today's journal</button></div>}
    {report.source === "mt5" && <p className="text-xs text-muted-foreground">Times use your local clock. Reset day changes the trading date. Fill in an SL/TP column means the original level was unavailable.</p>}
    {report.source === "mt5" && report.mt5Account && <p className="text-xs text-muted-foreground">Last sync: {report.accountSyncedAt ? new Date(report.accountSyncedAt).toLocaleString() : "Not synced"}</p>}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-8">
      <button type="button" disabled={demo} onClick={openBalance} className="rounded-lg border border-border bg-card px-3 py-2 text-left hover:bg-surface-alt"><span className="block text-xs text-muted-foreground">{`Initial Balance (${balanceCurrency})`}</span><span className="mt-1 block text-sm tabular-nums">{shownInitial?.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2}) ?? "Set balance"}</span></button>
      {[
        { label: `Current Balance (${balanceCurrency})`, value: balance?.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2}) ?? "—" },
        { label: "Today's P&L", value: formatMoney(todayTotal), tone: todayTotal > 0 ? "text-profit" : todayTotal < 0 ? "text-loss" : "text-info" },
        { label: "Today's Win/Loss", value: <><span className="text-profit">{todayWins}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{todayLosses}</span><span className="text-muted-foreground"> ={rows.filter(isJournalTradeEntered).length}</span></> },
        { label: "P&L (Overall)", value: formatMoney(allRows.reduce((sum, row) => sum + row.profit, 0)), tone: allRows.reduce((sum, row) => sum + row.profit, 0) > 0 ? "text-profit" : allRows.reduce((sum, row) => sum + row.profit, 0) < 0 ? "text-loss" : "" },
        { label: "Total Win/Loss", value: <><span className="text-profit">{allWins}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{allLosses}</span><span className="text-muted-foreground"> ={allRows.filter(isJournalTradeEntered).length}</span></> },
        { label: "Win Rate", value: `${winRate.toFixed(1)}%`, tone: allRows.length ? "text-profit" : "" },
        { label: "Profit / Loss ($)", value: <><span className="text-profit">{formatMoney(totalWins)}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{formatMoney(totalLosses)}</span></> },
      ].map(({ label, value, tone = "" }) => <div key={label} className="min-w-0 rounded-lg border border-border bg-card px-3 py-2"><p className="text-xs text-muted-foreground">{label}</p><p className={cn("mt-1 truncate text-base tabular-nums", !label.startsWith("Current Balance") && "font-semibold", tone)}>{value}</p></div>)}
    </div>

    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3 py-2"><div className="flex items-center gap-2"><h2 className="text-sm font-semibold">{report.source === "manual" ? "Today's Trades" : "MT5 Closed Trades"}</h2><span className="text-[11px] text-muted-foreground">{date}</span></div>{report.source === "manual" && <button disabled={demo} onClick={addRow} className="flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"><Plus className="size-3.5" /> Add Row</button>}</div>
      <p className="journal-scroll-hint">Swipe the table sideways to view all columns.</p>
      <div className="journal-table-scroll overflow-x-auto" role="region" aria-label="Journal trades table" tabIndex={0}><table className="journal-trades-table w-full min-w-[1800px] border-collapse text-xs">
        <thead className="bg-background/70 text-info"><tr>{["No.","Buy/Sell","Stock","Entry Time","Exit Time","QTY","Entry Price","Exit Price","S / L","T / P","Session","Profit","Reason","Confirmation","Correction","Exit",""].map((item) => <th key={item} className={cn("whitespace-nowrap border-b border-border px-2 py-2 font-semibold", ["Profit","Entry Time","Exit Time","QTY"].includes(item) ? "text-center" : "text-left", ["Entry Time","Exit Time"].includes(item)&&"journal-time-cell")}>{item}</th>)}</tr></thead>
        <tbody>{visibleRows.map((row) => <tr key={row.id} className="border-b border-border/70 last:border-0 hover:bg-background/40">
          <td className="px-2 py-1.5 text-muted-foreground">{rows.indexOf(row) + 1}</td>
          <td className={cn("journal-side-cell px-1", row.side === "Buy" ? "bg-profit/10" : "bg-loss/10")}>{report.source === "manual" ? <Select label={`Trade side ${row.id}`} value={row.side} onChange={(value) => updateRow(row.id,"side",value)} options={["Buy","Sell"]} /> : <span className="block px-2 py-1.5">{row.side}</span>}</td>
          <td className="journal-stock-cell px-1">{report.source === "manual" ? <EditableCell label={`Stock ${row.id}`} value={row.symbol} onChange={(value) => updateRow(row.id,"symbol",value)} /> : <span className="block px-2 py-1.5">{row.symbol}</span>}</td>
          <td className="journal-time-cell px-1">{report.source === "manual" ? <EditableCell label={`Entry time ${row.id}`} center value={row.time} onChange={(value) => updateRow(row.id,"time",value)} compact /> : <span className="block px-2 pt-1.5 pb-1 text-center tabular-nums">{row.time||"-"}</span>}{behaviour.revenge.has(row.id)?<span title={`${hintSettings.profile.mode} · matches your saved Revenge rule (under ${hintSettings.rules.revenge.minutes} minutes)`} className="mx-auto block w-fit rounded bg-loss/10 px-1 py-px text-[9px] leading-tight font-medium text-loss">Revenge</span>:behaviour.lossRecovery.has(row.id)?<span title={`${hintSettings.profile.mode} · matches your saved Loss Recovery rule (under ${hintSettings.rules.lossRecovery.minutes} minutes)`} className="mx-auto block w-fit rounded bg-warning/10 px-1 py-px text-[9px] leading-tight font-medium text-warning">Loss Recovery</span>:behaviour.quick.has(row.id)?<span title={`${hintSettings.profile.mode} · matches your saved Quick Trade rule (under ${hintSettings.rules.quick.minutes} minutes)`} className="mx-auto block w-fit rounded bg-warning/10 px-1 py-px text-[9px] leading-tight font-medium text-warning">Quick Trade</span>:null}</td>
          <td className="journal-time-cell px-1">{report.source === "manual" ? <EditableCell label={`Exit time ${row.id}`} center value={row.exitTime||""} onChange={(value)=>updateRow(row.id,"exitTime",value)} compact /> : <span className="block px-2 pt-1.5 pb-1 text-center tabular-nums">{row.exitTime||"-"}</span>}{behaviour.overtrading.has(row.id) && <span className="mx-auto block w-fit rounded bg-loss/10 px-1 text-[9px] leading-tight font-medium text-loss" title={`${hintSettings.rules.overtrading.count} or more trades in ${hintSettings.rules.overtrading.minutes} minutes, or the same session-day; your saved result filters apply`}>Overtrading</span>}</td>
          <td className="w-20 px-1 text-center tabular-nums">{report.source === "manual" ? <EditableCell label={`Quantity ${row.id}`} value={row.qty} numeric center onChange={(value) => updateRow(row.id,"qty",value)} compact /> : <span className="block px-2 pt-1.5 pb-1 text-center tabular-nums">{row.qty}</span>}{behaviour.qtyExceed.has(row.id) && <span className="block text-center text-[9px] leading-tight font-medium text-loss" title="Quantity above this trading day and symbol baseline, matching your saved result filters; the baseline resets whenever quantity is reduced">Exceed</span>}</td>
          <td className="w-24 px-1">{report.source === "manual" ? <EditableCell label={`Entry price ${row.id}`} value={row.entry} numeric onChange={(value) => updateRow(row.id,"entry",value)} price /> : <span className="block px-2 py-1.5">{formatJournalPrice(row.entry)}</span>}</td><td className="w-24 px-1">{report.source === "manual" ? <EditableCell label={`Exit price ${row.id}`} value={row.exitPrice||""} numeric onChange={(value) => updateRow(row.id,"exitPrice",value)} price /> : <span className="block px-2 py-1.5">{formatJournalPrice(row.exitPrice)||"-"}</span>}</td>
          <td className="w-24 px-1">{report.source === "manual" ? <EditableCell label={`Stop loss ${row.id}`} value={row.sl} numeric onChange={(value) => updateRow(row.id,"sl",value)} price /> : <ImportedLevel value={row.sl} exitPrice={row.exitPrice} hit={row.exit==="Stop Loss Hit"} name="Stop loss"/>}</td>
          <td className="w-24 px-1">{report.source === "manual" ? <EditableCell label={`Take profit ${row.id}`} value={row.tp} numeric onChange={(value) => updateRow(row.id,"tp",value)} price /> : <ImportedLevel value={row.tp} exitPrice={row.exitPrice} hit={row.exit==="Target Hit"} name="Take profit"/>}</td>
          <td className="w-24 px-1"><span className="block px-2 py-1.5">{report.source === "manual" ? sessionFromLocalTime(row.time, date) || "—" : row.session || "—"}</span></td>
          <td className={cn("w-28 px-1", row.profit > 0 ? "bg-profit/10" : row.profit < 0 ? "bg-loss/10" : "")}>{report.source === "manual" ? <input disabled={demo} aria-label={`Profit ${row.id}`} type="number" step="any" value={row.profit || ""} onChange={(e) => updateRow(row.id,"profit",e.target.value)} className={cn("w-full min-w-20 rounded border border-transparent bg-transparent px-2 py-1.5 text-center text-xs font-semibold tabular-nums outline-none focus:border-input focus:bg-background", row.profit < 0 ? "text-loss" : "text-profit")} /> : <span className={cn("block px-2 py-1.5 text-center font-semibold tabular-nums",row.profit<0?"text-loss":"text-profit")}>{formatMoney(row.profit)}</span>}</td>
          <td className="w-36 px-1"><Select label={`Reason ${row.id}`} value={row.reason} onChange={(value) => report.source === "manual" ? updateRow(row.id,"reason",value) : report.updateTradeDetails(row.id, { reason: value })} options={REASON_OPTIONS} /></td>
          <td className="journal-confirmation-cell px-1"><textarea disabled={demo} aria-label={`Confirmation ${row.id}`} rows={2} value={row.confirmation} onChange={e => report.source === "manual" ? updateRow(row.id, "confirmation", e.target.value) : report.updateTradeDetails(row.id, { confirmation: e.target.value })} className="journal-confirmation-input" /></td>
          <td className="w-36 px-1"><Select label={`Correction ${row.id}`} value={displayCorrection(row.correction)} onChange={(value) => report.source === "manual" ? updateRow(row.id,"correction",value) : report.updateTradeDetails(row.id, { correction: value })} options={CORRECTION_OPTIONS} /></td>
          <td className={cn("w-36 px-1", row.exit === "Stop Loss Hit" ? "bg-loss/10" : row.exit === "Manual Exit" ? "bg-info/10" : "")}>{report.source === "manual" ? <Select label={`Exit ${row.id}`} value={row.exit} onChange={(value) => updateRow(row.id,"exit",value)} options={["", "Manual Exit", "Stop Loss Hit", "Target Hit"]} /> : <span className="block px-2 py-1.5">{row.exit}</span>}</td>
          <td className="px-1">{report.source === "manual" && <button disabled={demo} aria-label={`Remove trade ${row.id}`} onClick={() => updateDay((current) => ({ ...current, rows: current.rows.filter((item) => item.id !== row.id) }))} className="rounded p-1 text-muted-foreground hover:bg-loss/10 hover:text-loss"><Trash2 className="size-3.5" /></button>}</td>
        </tr>)}</tbody>
        <tfoot className="bg-background/70"><tr><td colSpan={11} className="px-3 py-2.5 font-medium">{filter === "All trades" ? "Total:" : "Filtered total:"}</td><td className={cn("px-2 py-2.5 text-center font-semibold tabular-nums", filteredTotal < 0 ? "text-loss" : "text-profit")}>{formatMoney(filteredTotal)}</td><td colSpan={3} className="px-2 py-2.5 text-right whitespace-nowrap">{`Current Balance (${balanceCurrency}):`}</td><td className="px-2 py-2.5 text-profit tabular-nums">{formatBalance(balance)}</td><td /></tr></tfoot>
      </table></div>
      <div className="journal-mobile-totals" aria-label="Journal totals" aria-live="polite">
        <div><span>{filter === "All trades" ? "Total profit" : "Filtered profit"}</span><strong className={filteredTotal < 0 ? "text-loss" : "text-profit"}>{formatMoney(filteredTotal)}</strong></div>
        <div><span>Current balance ({balanceCurrency})</span><strong className="text-profit">{formatBalance(balance)}</strong></div>
      </div>
      {visibleRows.length === 0 && rows.length > 0 && <p className="p-4 text-center text-xs text-muted-foreground">No trades match this filter.</p>}
      {rows.length === 0 ? <div className="border-t border-border px-3 py-3 text-xs text-muted-foreground">No trades saved for this date yet. Add a row to start this day’s journal.</div> : null}
      <div className="flex items-center gap-1 border-t border-border px-3 py-2 text-[11px] text-muted-foreground"><CircleHelp className="size-3.5" /> {report.source === "manual" ? "Entries save automatically in this browser under the selected trading date." : report.loading ? "Fetching from Supabase…" : `MT5 data auto-refreshes every ${report.intervalSeconds} seconds while this page is open.`} Table scrolls horizontally on small screens.</div>
    </section>

    {report.source === "mt5" && report.error && <p role="alert" className="rounded-md border border-loss/30 bg-loss/10 px-3 py-2 text-xs text-loss">{report.error}. Apply the latest Supabase journal migrations if the schema is missing.</p>}

    {balancePrompt && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"><form role="dialog" aria-modal="true" aria-labelledby="balance-title" onSubmit={(event) => { event.preventDefault(); saveBalance(); }} className="w-full max-w-sm space-y-4 rounded-lg border border-border bg-card p-5 shadow-2xl"><h3 id="balance-title" className="font-semibold">Initial Balance (USD)</h3><input autoFocus type="number" min="0" step="any" required value={balanceDraft} onChange={(event) => setBalanceDraft(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"/><div className="flex justify-end gap-2"><button type="button" onClick={() => setBalancePrompt(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button><button type="submit" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Save balance</button></div></form></div>}
    {clearAllOpen && <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"><section role="dialog" aria-modal="true" aria-labelledby="clear-journal-title" className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-2xl"><div className="flex items-center justify-between gap-3"><h3 id="clear-journal-title" className="font-semibold">Clear sample data?</h3><button onClick={() => setClearAllOpen(false)} aria-label="Close" className="rounded-md p-1 text-muted-foreground hover:bg-surface-alt"><X className="size-4"/></button></div><p className="mt-2 text-sm text-muted-foreground">Only sample template entries are removed. Your real manual and imported trades will remain.</p><div className="mt-5 flex justify-end gap-2"><button onClick={() => setClearAllOpen(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button><button onClick={clearAll} className="rounded-md bg-loss px-3 py-2 text-sm font-semibold text-white">Clear Sample Data</button></div></section></div>}
  </div>;
}
