import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, CircleHelp, Crown, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAccess } from "@/components/access/AccessContext";
import { emptyJournalDay, JOURNAL_CHANGED_EVENT, JOURNAL_STORAGE_KEY, readJournalStore, localDateKey, isJournalTradeEntered, type JournalDayData as JournalDay, type JournalTrade as Trade, type JournalStoreData as JournalStore } from "@/lib/journal-store";
import { getJournalDayKey, RESET_TIME_OPTIONS, sessionFromLocalTime, useJournalReport } from "@/lib/journal-report";

const STORAGE_KEY = JOURNAL_STORAGE_KEY;
const TEMPLATE_DATE = "2026-11-27";
const mistakes = ["Overtrading", "Revenge", "Early Entries", "Qty Exceeds", "Range Trading", "Loss Recovery", "Sitting in Hope", "Cheap Trade", "Daily P/L", "Off Computer"];
const rules = ["Gap in Trades", "Min Trades", "Focus One", "No Inbetween", "Session-Based", "Qty Control", "No Range", "No Revenge", "Quality Trades", "Stop Somewhere"];
const seed: Trade[] = [
  ["Sell","05:38 AM","0.08","2636.12","2639.50","2630.00",-19.52,"Manual Exit"],
  ["Buy","05:53 AM","0.05","2634.98","2638.00","2630.00",-9.80,"Stop Loss Hit"],
  ["Sell","06:30 AM","0.10","2637.45","2641.00","2631.00",-37.50,"Manual Exit"],
  ["Buy","06:31 AM","0.10","2631.70","2628.00","2638.00",5.40,"Manual Exit"],
  ["Sell","06:38 AM","0.10","2634.20","2638.00","2628.00",-49.40,"Manual Exit"],
  ["Sell","06:50 AM","0.03","2632.10","2634.50","2629.00",-1.74,"Manual Exit"],
  ["Buy","07:14 AM","0.05","2630.15","2626.00","2637.00",34.20,"Manual Exit"],
  ["Sell","07:17 AM","0.05","2633.65","2636.50","2628.00",-11.25,"Stop Loss Hit"],
  ["Buy","07:18 AM","0.05","2631.65","2628.50","2636.00",4.90,"Manual Exit"],
  ["Buy","07:24 AM","0.05","2631.10","2629.00","2635.50",-13.40,"Manual Exit"],
  ["Sell","07:25 AM","0.05","2630.85","2632.50","2627.50",-12.70,"Manual Exit"],
  ["Sell","07:26 AM","0.05","2631.40","2634.00","2627.00",-20.80,"Stop Loss Hit"],
  ["Sell","07:32 AM","0.05","2630.00","2633.50","2626.00",-16.75,"Manual Exit"],
  ["Sell","07:45 AM","0.05","2629.95","2632.50","2625.50",-13.65,"Stop Loss Hit"],
].map((r, i) => ({ id: i + 1, side: r[0] as Trade["side"], symbol: "XAUUSD", time: r[1] as string, qty: r[2] as string, entry: r[3] as string, sl: r[4] as string, tp: r[5] as string, session: "Tokyo", profit: r[6] as number, reason: "", confirmation: "", correction: "", exit: r[7] as string }));

const emptyDay = emptyJournalDay;
const sampleDay = (): JournalDay => ({ ...emptyDay(), rows: seed, initialBalance: "5000", isSample: true });

function readStore(): JournalStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as JournalStore;
      if (parsed?.days && typeof parsed.days === "object") return { days: parsed.days, samplesCleared: parsed.samplesCleared === true };
    }
  } catch { /* Start with a clearly labeled example when browser storage is unavailable. */ }
  const stored = readJournalStore();
  return Object.keys(stored.days).length || stored.samplesCleared ? stored : { days: { [TEMPLATE_DATE]: sampleDay() }, samplesCleared: false };
}

function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: string[]; label: string }) {
  return <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="w-full min-w-24 rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground outline-none focus:ring-1 focus:ring-primary">{options.map((o) => <option key={o} value={o}>{o}</option>)}</select>;
}

function EditableCell({ label, value, onChange, numeric = false }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean }) {
  return <input aria-label={label} inputMode={numeric ? "decimal" : "text"} value={value} onChange={(e) => onChange(e.target.value)} className="w-full min-w-20 rounded border border-transparent bg-transparent px-2 py-1.5 text-xs outline-none focus:border-input focus:bg-background" />;
}

const blankTrade = (id: number): Trade => ({ id, side: "Buy", symbol: "", time: "", qty: "", entry: "", sl: "", tp: "", session: "", profit: 0, reason: "", confirmation: "", correction: "", exit: "" });

export function Journal({ onNavigate }: { onNavigate?: (page: "Membership" | "Settings") => void }) {
  const [store, setStore] = useState<JournalStore>(readStore);
  const report = useJournalReport();
  const [date, setDate] = useState(() => getJournalDayKey(new Date()));
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [balancePrompt, setBalancePrompt] = useState(false);
  const [balanceDraft, setBalanceDraft] = useState("");
  const { plan, isAdmin } = useAccess();
  const day = store.days[date] ?? emptyDay();
  const importedRows = report.entries.filter((entry) => entry.date === date).map((entry) => entry.trade);
  const rows = report.source === "manual" ? day.rows : importedRows;
  const allRows = report.entries.map((entry) => entry.trade);
  const todayTotal = useMemo(() => rows.filter(isJournalTradeEntered).reduce((sum, row) => sum + (Number(row.profit) || 0), 0), [rows]);
  const allWins = allRows.filter((row) => row.profit > 0).length;
  const allLosses = allRows.filter((row) => row.profit < 0).length;
  const todayWins = rows.filter((row) => row.profit > 0).length;
  const todayLosses = rows.filter((row) => row.profit < 0).length;
  const winRate = allRows.length ? (allWins / allRows.length) * 100 : 0;
  const totalWins = allRows.reduce((sum, row) => sum + Math.max(row.profit, 0), 0);
  const totalLosses = allRows.reduce((sum, row) => sum + Math.abs(Math.min(row.profit, 0)), 0);
  const balance = report.source === "mt5" ? report.currentBalance : report.initialBalance === null ? null : report.initialBalance + todayTotal;
  useEffect(() => {
    if (report.source === "mt5" && !report.accountSyncedAt) return;
    if (report.savedInitialBalance === undefined) { setBalanceDraft(report.initialBalance === null ? "" : String(report.initialBalance)); setBalancePrompt(true); }
  }, [report.source, report.accountSyncedAt, report.savedInitialBalance, report.initialBalance]);
  const openBalance = () => { setBalanceDraft(report.initialBalance === null ? "" : String(report.initialBalance)); setBalancePrompt(true); };
  const saveBalance = () => { if (!balanceDraft.trim() || !Number.isFinite(Number(balanceDraft)) || Number(balanceDraft) < 0) return; report.saveInitialBalance(balanceDraft); setBalancePrompt(false); };

  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); window.dispatchEvent(new Event(JOURNAL_CHANGED_EVENT)); } catch { /* Keep the current session usable when storage is unavailable. */ } }, [store]);

  useEffect(() => {
    if (report.source !== "manual") return;
    if (rows.length >= 5) return;
    updateDay((current) => ({ ...current, rows: [...current.rows, ...Array.from({ length: 5 - current.rows.length }, (_, index) => blankTrade(Date.now() + index))] }));
  }, [date, rows.length, report.source]);

  const updateDay = (change: (current: JournalDay) => JournalDay) => setStore((current) => ({ ...current, days: { ...current.days, [date]: change(current.days[date] ?? emptyDay()) } }));
  const updateRow = (id: number, key: keyof Trade, value: string) => updateDay((current) => ({ ...current, rows: current.rows.map((row) => row.id === id ? { ...row, [key]: key === "profit" ? (value === "" ? 0 : Number(value)) : value } : row) }));
  const toggle = (key: "selectedMistakes" | "selectedRules", value: string) => updateDay((current) => {
    const list = current[key];
    return { ...current, [key]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value] };
  });
  const changeDate = (step: number) => {
    const next = new Date(`${date}T12:00:00`); next.setDate(next.getDate() + step);
    const y = next.getFullYear(), m = String(next.getMonth() + 1).padStart(2, "0"), d = String(next.getDate()).padStart(2, "0");
    setDate(`${y}-${m}-${d}`);
  };
  const changeResetTime = (value: string) => {
    const wasOnCurrentJournalDay = date === getJournalDayKey(new Date(), report.resetTime);
    report.setResetTime(value);
    if (wasOnCurrentJournalDay) setDate(getJournalDayKey(new Date(), value));
  };
  const clearSample = () => setStore((current) => {
    const days = { ...current.days }; delete days[TEMPLATE_DATE];
    return { days, samplesCleared: true };
  });
  const clearAll = () => { setStore({ days: {}, samplesCleared: true }); setDate(getJournalDayKey(new Date(), report.resetTime)); setClearAllOpen(false); };
  const addRow = () => updateDay((current) => ({ ...current, rows: [...current.rows, { id: Date.now(), side: "Buy", symbol: "", time: "", qty: "", entry: "", sl: "", tp: "", session: "", profit: 0, reason: "", confirmation: "", correction: "", exit: "" }] }));
  const formatMoney = (value: number) => value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatBalance = (value: number | null) => value === null ? "—" : `${report.source === "mt5" && report.currency ? report.currency + " " : ""}${formatMoney(value)}`;

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2"><button onClick={() => { if (plan === "Free" && !isAdmin) onNavigate?.("Membership"); else { try { localStorage.setItem("discipline.settings.open-tab", "Integrations"); } catch { /* Navigation still works when storage is blocked. */ } onNavigate?.("Settings"); } }} className="inline-flex items-center gap-1.5 rounded-md border border-primary/50 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/25"><Crown className="size-3.5"/>Broker Integrations</button><span className="flex items-center gap-2 text-sm"><span className="size-2.5 rounded-full bg-profit" />{report.source === "mt5" ? "MT5 cloud journal" : "Manual journal"}</span></div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="inline-flex rounded-md border border-border bg-card p-0.5" role="group" aria-label="Journal data source">
          <button type="button" aria-pressed={report.source === "manual"} onClick={() => report.setSource("manual")} className={cn("rounded px-2.5 py-1.5 text-xs font-medium",report.source === "manual"?"bg-primary text-primary-foreground":"text-muted-foreground hover:bg-surface-alt")}>Manual Entry</button>
          <button type="button" aria-pressed={report.source === "mt5"} onClick={() => report.setSource("mt5")} className={cn("rounded px-2.5 py-1.5 text-xs font-medium",report.source === "mt5"?"bg-primary text-primary-foreground":"text-muted-foreground hover:bg-surface-alt")}>MT5 From local</button>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={() => changeDate(-1)} aria-label="Previous day" className="rounded-md border border-border bg-card p-2 hover:bg-surface-alt"><ArrowLeft className="size-4" /></button>
          <label className="flex items-center gap-2 rounded-md border border-border bg-card px-2"><CalendarDays className="size-4 text-info" /><input aria-label="Journal date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="bg-transparent px-1 py-2 text-sm text-foreground outline-none" /></label>
          <button onClick={() => changeDate(1)} aria-label="Next day" className="rounded-md border border-border bg-card p-2 hover:bg-surface-alt"><ArrowRight className="size-4" /></button>
        </div>
        <label className="flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1.5 text-xs"><span className="whitespace-nowrap text-muted-foreground">Reset day</span><select aria-label="Trading day reset time" value={report.resetTime} onChange={(event)=>changeResetTime(event.target.value)} className="bg-transparent font-medium text-foreground outline-none">{RESET_TIME_OPTIONS.map((time)=>{const [hour,minute]=time.split(":").map(Number);const label=new Date(2020,0,1,hour,minute).toLocaleTimeString([],{hour:"numeric",minute:"2-digit",hour12:true}).replace(":00","");return <option key={time} value={time}>{label}</option>;})}</select></label>
        {report.source === "mt5" && <button type="button" onClick={report.refresh} disabled={report.loading} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-alt disabled:opacity-50"><RefreshCw className={cn("size-3.5",report.loading&&"animate-spin")}/>Refresh</button>}
        {report.source === "manual" && day.isSample && <button onClick={clearSample} className="rounded-md border border-warning/50 bg-warning/10 px-2.5 py-2 text-xs font-semibold text-warning hover:bg-warning/15">Clear sample data</button>}
        {report.source === "manual" && <button onClick={() => setClearAllOpen(true)} className="rounded-md border border-loss/40 px-2.5 py-2 text-xs font-medium text-loss hover:bg-loss/10">Clear all journal data</button>}
      </div>
    </div>

    {report.source === "manual" && day.isSample && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/35 bg-warning/10 px-3 py-2 text-xs text-warning"><span><b>Sample template data</b> · This example belongs only to 27 Nov 2026. Other dates have their own saved entries.</span><button onClick={clearSample} className="font-semibold underline underline-offset-2">Remove sample</button></div>}

    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-8">
      <button type="button" onClick={openBalance} className="rounded-lg border border-border bg-card px-3 py-2 text-left hover:bg-surface-alt"><span className="block text-xs text-muted-foreground">Initial Balance (USD)</span><span className="mt-1 block text-sm tabular-nums">{report.initialBalance?.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2}) ?? "Set balance"}</span></button>
      {[
        { label: "Current Balance (USD)", value: balance?.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2}) ?? "—" },
        { label: "P&L (Today)", value: formatMoney(todayTotal), tone: todayTotal > 0 ? "text-profit" : todayTotal < 0 ? "text-loss" : "" },
        { label: "P&L (Overall)", value: formatMoney(allRows.reduce((sum, row) => sum + row.profit, 0)), tone: allRows.reduce((sum, row) => sum + row.profit, 0) > 0 ? "text-profit" : allRows.reduce((sum, row) => sum + row.profit, 0) < 0 ? "text-loss" : "" },
        { label: "Today's Win/Loss", value: <><span className="text-profit">{todayWins}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{todayLosses}</span><span className="text-muted-foreground"> ={rows.filter(isJournalTradeEntered).length}</span></> },
        { label: "Total Win/Loss", value: <><span className="text-profit">{allWins}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{allLosses}</span></> },
        { label: "Win Rate", value: `${winRate.toFixed(1)}%`, tone: allRows.length ? "text-profit" : "" },
        { label: "Profit / Loss ($)", value: <><span className="text-profit">{formatMoney(totalWins)}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{formatMoney(totalLosses)}</span></> },
      ].map(({ label, value, tone = "" }) => <div key={label} className="min-w-0 rounded-lg border border-border bg-card px-3 py-2"><p className="text-xs text-muted-foreground">{label}</p><p className={cn("mt-1 truncate text-base tabular-nums", label !== "Current Balance (USD)" && "font-semibold", tone)}>{value}</p></div>)}
    </div>

    {report.source === "manual" && <div className="grid gap-2">
      <label className="grid grid-cols-[150px_1fr] items-center gap-2 rounded-lg border border-profit/50 bg-profit/5 p-2.5 max-sm:grid-cols-1"><span className="text-sm font-semibold">Strategy</span><input value={day.strategy} onChange={(e) => updateDay((current) => ({ ...current, strategy: e.target.value }))} placeholder="Enter strategy..." className="min-w-0 rounded-md border border-profit/40 bg-background/60 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-profit" /></label>
      <div className="grid grid-cols-[150px_1fr] gap-2 rounded-lg border border-loss/30 bg-loss/5 p-2.5 max-sm:grid-cols-1"><span className="pt-1 text-sm font-semibold">Today's Mistakes</span><div className="flex flex-wrap gap-1.5">{mistakes.map((item) => <button key={item} onClick={() => toggle("selectedMistakes", item)} className={cn("rounded-full border px-3 py-1 text-xs transition", day.selectedMistakes.includes(item) ? "border-loss bg-loss/20 text-white" : "border-border bg-card hover:border-loss/60")}>{item}</button>)}</div></div>
      <div className="grid grid-cols-[150px_1fr] gap-2 rounded-lg border border-info/30 bg-info/5 p-2.5 max-sm:grid-cols-1"><span className="pt-1 text-sm font-semibold">Followed Rules Today</span><div className="flex flex-wrap gap-1.5">{rules.map((item) => <button key={item} onClick={() => toggle("selectedRules", item)} className={cn("rounded-full border px-3 py-1 text-xs transition", day.selectedRules.includes(item) ? "border-info bg-info/20 text-white" : "border-border bg-card hover:border-info/60")}>{item}</button>)}</div></div>
    </div>}

    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3 py-2"><div className="flex items-center gap-2"><h2 className="text-sm font-semibold">{report.source === "manual" ? "Today's Trades" : "MT5 Closed Trades"}</h2><span className="text-[11px] text-muted-foreground">{date}</span></div>{report.source === "manual" && <button onClick={addRow} className="flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"><Plus className="size-3.5" /> Add Row</button>}</div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1500px] border-collapse text-xs">
        <thead className="bg-background/70 text-info"><tr>{["No.","Buy/Sell","Stock","Time","QTY","Entry Price","S / L","T / P","Session","Profit","Reason","Confirmation","Correction","Exit",""].map((item) => <th key={item} className={cn("whitespace-nowrap border-b border-border px-2 py-2 font-semibold", item === "Profit" ? "text-center" : "text-left")}>{item}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id} className="border-b border-border/70 last:border-0 hover:bg-background/40">
          <td className="px-2 py-1.5 text-muted-foreground">{index + 1}</td>
          <td className={cn("w-24 px-1", row.side === "Buy" ? "bg-profit/10" : "bg-loss/10")}>{report.source === "manual" ? <Select label={`Trade side ${row.id}`} value={row.side} onChange={(value) => updateRow(row.id,"side",value)} options={["Buy","Sell"]} /> : <span className="block px-2 py-1.5">{row.side}</span>}</td>
          <td className="w-28 px-1">{report.source === "manual" ? <EditableCell label={`Stock ${row.id}`} value={row.symbol} onChange={(value) => updateRow(row.id,"symbol",value)} /> : <span className="block px-2 py-1.5">{row.symbol}</span>}</td>
          <td className="w-28 px-1">{report.source === "manual" ? <EditableCell label={`Time ${row.id}`} value={row.time} onChange={(value) => updateRow(row.id,"time",value)} /> : <span className="block px-2 py-1.5">{row.time}</span>}</td>
          <td className="w-20 px-1">{report.source === "manual" ? <EditableCell label={`Quantity ${row.id}`} value={row.qty} numeric onChange={(value) => updateRow(row.id,"qty",value)} /> : <span className="block px-2 py-1.5">{row.qty}</span>}</td>
          <td className="w-24 px-1">{report.source === "manual" ? <EditableCell label={`Entry price ${row.id}`} value={row.entry} numeric onChange={(value) => updateRow(row.id,"entry",value)} /> : <span className="block px-2 py-1.5">{row.entry}</span>}</td>
          <td className="w-24 px-1">{report.source === "manual" ? <EditableCell label={`Stop loss ${row.id}`} value={row.sl} numeric onChange={(value) => updateRow(row.id,"sl",value)} /> : <span className="block px-2 py-1.5">{row.sl}</span>}</td>
          <td className="w-24 px-1">{report.source === "manual" ? <EditableCell label={`Take profit ${row.id}`} value={row.tp} numeric onChange={(value) => updateRow(row.id,"tp",value)} /> : <span className="block px-2 py-1.5">{row.tp}</span>}</td>
          <td className="w-24 px-1"><span className="block px-2 py-1.5">{report.source === "manual" ? sessionFromLocalTime(row.time, date) || "—" : row.session || "—"}</span></td>
          <td className={cn("w-28 px-1", row.profit > 0 ? "bg-profit/10" : row.profit < 0 ? "bg-loss/10" : "")}>{report.source === "manual" ? <input aria-label={`Profit ${row.id}`} type="number" step="any" value={row.profit || ""} onChange={(e) => updateRow(row.id,"profit",e.target.value)} className={cn("w-full min-w-20 rounded border border-transparent bg-transparent px-2 py-1.5 text-center text-xs font-semibold tabular-nums outline-none focus:border-input focus:bg-background", row.profit < 0 ? "text-loss" : "text-profit")} /> : <span className={cn("block px-2 py-1.5 text-center font-semibold tabular-nums",row.profit<0?"text-loss":"text-profit")}>{formatMoney(row.profit)}</span>}</td>
          <td className="w-36 px-1"><Select label={`Reason ${row.id}`} value={row.reason} onChange={(value) => report.source === "manual" ? updateRow(row.id,"reason",value) : report.updateTradeDetails(row.id, { reason: value })} options={["", "Choch + FVG", "Breakout", "Brkout + Retest", "LQ Sweep", "Double Candle / 2 Brk", "Harmi Brk", "Pullback", "FIB", "S/R / OB / Level", "EMA B/B"]} /></td>
          <td className="w-40 px-1">{report.source === "manual" ? <EditableCell label={`Confirmation ${row.id}`} value={row.confirmation} onChange={(value) => updateRow(row.id,"confirmation",value)} /> : <span className="block px-2 py-1.5">{row.confirmation}</span>}</td>
          <td className="w-36 px-1"><Select label={`Correction ${row.id}`} value={row.correction} onChange={(value) => report.source === "manual" ? updateRow(row.id,"correction",value) : report.updateTradeDetails(row.id, { correction: value })} options={["", "Top Entry", "In candle Range", "Inbetween Entry", "Short Stoploss", "Big Stoploss", "Early Entry", "FOMO", "Unnecessary", "No Confirmation", "SL illogical", "Fomo", "Range Entry", "Trail SL"]} /></td>
          <td className={cn("w-36 px-1", row.exit === "Stop Loss Hit" ? "bg-loss/10" : row.exit === "Manual Exit" ? "bg-info/10" : "")}>{report.source === "manual" ? <Select label={`Exit ${row.id}`} value={row.exit} onChange={(value) => updateRow(row.id,"exit",value)} options={["", "Manual Exit", "Stop Loss Hit", "Target Hit"]} /> : <span className="block px-2 py-1.5">{row.exit}</span>}</td>
          <td className="px-1">{report.source === "manual" && <button aria-label={`Remove trade ${row.id}`} onClick={() => updateDay((current) => ({ ...current, rows: current.rows.filter((item) => item.id !== row.id) }))} className="rounded p-1 text-muted-foreground hover:bg-loss/10 hover:text-loss"><Trash2 className="size-3.5" /></button>}</td>
        </tr>)}</tbody>
        <tfoot className="bg-background/70"><tr><td colSpan={9} className="px-3 py-2.5 font-medium">Total:</td><td className={cn("px-2 py-2.5 text-center font-semibold", todayTotal < 0 ? "text-loss" : "text-profit")}>{formatMoney(todayTotal)}</td><td colSpan={3} /><td className="px-2 py-2.5 text-right">Balance:</td><td className="px-2 py-2.5 text-profit">{formatBalance(balance)}</td><td /></tr></tfoot>
      </table></div>
      {rows.length === 0 ? <div className="border-t border-border px-3 py-3 text-xs text-muted-foreground">No trades saved for this date yet. Add a row to start this day’s journal.</div> : null}
      <div className="flex items-center gap-1 border-t border-border px-3 py-2 text-[11px] text-muted-foreground"><CircleHelp className="size-3.5" /> {report.source === "manual" ? "Entries save automatically in this browser under the selected trading date." : report.loading ? "Fetching from Supabase every 60 seconds…" : "MT5 data auto-refreshes every 60 seconds while this page is open. Use Refresh to check now."} Table scrolls horizontally on small screens.</div>
    </section>

    {report.source === "mt5" && report.error && <p role="alert" className="rounded-md border border-loss/30 bg-loss/10 px-3 py-2 text-xs text-loss">{report.error}. Apply the latest Supabase journal migrations if the schema is missing.</p>}

    {balancePrompt && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"><form role="dialog" aria-modal="true" aria-labelledby="balance-title" onSubmit={(event) => { event.preventDefault(); saveBalance(); }} className="w-full max-w-sm space-y-4 rounded-lg border border-border bg-card p-5 shadow-2xl"><h3 id="balance-title" className="font-semibold">Initial Balance (USD)</h3><input autoFocus type="number" min="0" step="any" required value={balanceDraft} onChange={(event) => setBalanceDraft(event.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"/><div className="flex justify-end gap-2"><button type="button" onClick={() => setBalancePrompt(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button><button type="submit" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Save balance</button></div></form></div>}
    {clearAllOpen && <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"><section role="dialog" aria-modal="true" aria-labelledby="clear-journal-title" className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-2xl"><div className="flex items-center justify-between gap-3"><h3 id="clear-journal-title" className="font-semibold">Clear all journal data?</h3><button onClick={() => setClearAllOpen(false)} aria-label="Close" className="rounded-md p-1 text-muted-foreground hover:bg-surface-alt"><X className="size-4"/></button></div><p className="mt-2 text-sm text-muted-foreground">This removes every saved journal day from this browser, including the sample template. This can’t be undone.</p><div className="mt-5 flex justify-end gap-2"><button onClick={() => setClearAllOpen(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button><button onClick={clearAll} className="rounded-md bg-loss px-3 py-2 text-sm font-semibold text-white">Clear all data</button></div></section></div>}
  </div>;
}
