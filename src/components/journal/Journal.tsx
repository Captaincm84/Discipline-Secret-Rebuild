import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, CircleHelp, Cloud, Crown, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAccess } from "@/components/access/AccessContext";
import { emptyJournalDay, JOURNAL_CHANGED_EVENT, JOURNAL_STORAGE_KEY, readJournalStore, localDateKey, isJournalTradeEntered, type JournalDayData as JournalDay, type JournalTrade as Trade, type JournalStoreData as JournalStore } from "@/lib/journal-store";
import { isSupabaseConfigured, supabaseAuth, supabaseRest } from "@/lib/supabase";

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

type CloudMt5Trade = { id: string; symbol: string; side: "buy" | "sell" | "long" | "short"; quantity: number | string | null; entry_price: number | string | null; exit_price: number | string | null; pnl: number | string | null; opened_at: string | null; closed_at: string | null; notes: string | null };

export function Journal({ onNavigate }: { onNavigate?: (page: "Membership" | "Settings") => void }) {
  const [store, setStore] = useState<JournalStore>(readStore);
  const [date, setDate] = useState(localDateKey());
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [mt5Trades, setMt5Trades] = useState<CloudMt5Trade[]>([]);
  const [mt5Loading, setMt5Loading] = useState(false);
  const [mt5Error, setMt5Error] = useState("");
  const [mt5Reload, setMt5Reload] = useState(0);
  const { plan, isAdmin } = useAccess();
  const day = store.days[date] ?? emptyDay();
  const rows = day.rows;
  const todayTotal = useMemo(() => rows.filter(isJournalTradeEntered).reduce((sum, row) => sum + (Number(row.profit) || 0), 0), [rows]);
  const allRows = useMemo(() => Object.values(store.days).flatMap((item) => item.rows.filter(isJournalTradeEntered)), [store.days]);
  const allWins = allRows.filter((row) => row.profit > 0).length;
  const allLosses = allRows.filter((row) => row.profit < 0).length;
  const winRate = allRows.length ? (allWins / allRows.length) * 100 : 0;
  const totalWins = allRows.reduce((sum, row) => sum + Math.max(row.profit, 0), 0);
  const totalLosses = allRows.reduce((sum, row) => sum + Math.abs(Math.min(row.profit, 0)), 0);
  const balance = day.initialBalance.trim() && Number.isFinite(Number(day.initialBalance)) ? Number(day.initialBalance) + todayTotal : null;

  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); window.dispatchEvent(new Event(JOURNAL_CHANGED_EVENT)); } catch { /* Keep the current session usable when storage is unavailable. */ } }, [store]);

  useEffect(() => {
    if (!isSupabaseConfigured) { setMt5Trades([]); setMt5Error("Connect Supabase to load cloud-synced MT5 trades."); return; }
    if (!supabaseAuth.readSession()) { setMt5Trades([]); setMt5Error("Sign in to view your cloud-synced MT5 trades."); return; }
    let active = true;
    setMt5Loading(true); setMt5Error("");
    const start = new Date(`${date}T00:00:00`);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    const query = `trades?select=id,symbol,side,quantity,entry_price,exit_price,pnl,opened_at,closed_at,notes&source=eq.mt5_bridge&closed_at=gte.${encodeURIComponent(start.toISOString())}&closed_at=lt.${encodeURIComponent(end.toISOString())}&order=closed_at.asc&limit=500`;
    void supabaseRest<CloudMt5Trade[]>(query).then((result) => { if (active) setMt5Trades(result); })
      .catch((cause) => { if (active) { setMt5Trades([]); setMt5Error(cause instanceof Error ? cause.message : "MT5 cloud trades could not be loaded."); } })
      .finally(() => { if (active) setMt5Loading(false); });
    const refreshAfterAuth = () => setMt5Reload((value) => value + 1);
    window.addEventListener("discipline-auth-changed", refreshAfterAuth);
    return () => { active = false; window.removeEventListener("discipline-auth-changed", refreshAfterAuth); };
  }, [date, mt5Reload]);

  useEffect(() => {
    if (rows.length >= 5) return;
    updateDay((current) => ({ ...current, rows: [...current.rows, ...Array.from({ length: 5 - current.rows.length }, (_, index) => blankTrade(Date.now() + index))] }));
  }, [date, rows.length]);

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
  const clearSample = () => setStore((current) => {
    const days = { ...current.days }; delete days[TEMPLATE_DATE];
    return { days, samplesCleared: true };
  });
  const clearAll = () => { setStore({ days: {}, samplesCleared: true }); setDate(localDateKey()); setClearAllOpen(false); };
  const addRow = () => updateDay((current) => ({ ...current, rows: [...current.rows, { id: Date.now(), side: "Buy", symbol: "", time: "", qty: "", entry: "", sl: "", tp: "", session: "", profit: 0, reason: "", confirmation: "", correction: "", exit: "" }] }));
  const formatMoney = (value: number) => value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2"><button onClick={() => { if (plan === "Free" && !isAdmin) onNavigate?.("Membership"); else { try { localStorage.setItem("discipline.settings.open-tab", "Integrations"); } catch { /* Navigation still works when storage is blocked. */ } onNavigate?.("Settings"); } }} className="inline-flex items-center gap-1.5 rounded-md border border-primary/50 bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/25"><Crown className="size-3.5"/>Broker Integrations</button><span className="flex items-center gap-2 text-sm"><span className="size-2.5 rounded-full bg-profit" />MT5 waiting</span></div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="flex items-center gap-1.5">
          <button onClick={() => changeDate(-1)} aria-label="Previous day" className="rounded-md border border-border bg-card p-2 hover:bg-surface-alt"><ArrowLeft className="size-4" /></button>
          <label className="flex items-center gap-2 rounded-md border border-border bg-card px-2"><CalendarDays className="size-4 text-info" /><input aria-label="Journal date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="bg-transparent px-1 py-2 text-sm text-foreground outline-none" /></label>
          <button onClick={() => changeDate(1)} aria-label="Next day" className="rounded-md border border-border bg-card p-2 hover:bg-surface-alt"><ArrowRight className="size-4" /></button>
        </div>
        {day.isSample && <button onClick={clearSample} className="rounded-md border border-warning/50 bg-warning/10 px-2.5 py-2 text-xs font-semibold text-warning hover:bg-warning/15">Clear sample data</button>}
        <button onClick={() => setClearAllOpen(true)} className="rounded-md border border-loss/40 px-2.5 py-2 text-xs font-medium text-loss hover:bg-loss/10">Clear all journal data</button>
      </div>
    </div>

    {day.isSample && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/35 bg-warning/10 px-3 py-2 text-xs text-warning"><span><b>Sample template data</b> · This example belongs only to 27 Nov 2026. Other dates have their own saved entries.</span><button onClick={clearSample} className="font-semibold underline underline-offset-2">Remove sample</button></div>}

    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-8">
      <label className="rounded-lg border border-border bg-card px-3 py-2"><span className="block text-xs text-muted-foreground">Initial Balance</span><span className="mt-1 flex items-center gap-1 text-sm font-semibold tabular-nums"><span>₹</span><input aria-label="Initial Balance" inputMode="decimal" value={day.initialBalance} onChange={(e) => updateDay((current) => ({ ...current, initialBalance: e.target.value }))} placeholder="—" className="w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground" /></span></label>
      {[
        { label: "Balance", value: balance === null ? "—" : formatMoney(balance) },
        { label: "P&L (Today)", value: formatMoney(todayTotal), tone: todayTotal > 0 ? "text-profit" : todayTotal < 0 ? "text-loss" : "" },
        { label: "P&L (Overall)", value: formatMoney(allRows.reduce((sum, row) => sum + row.profit, 0)), tone: allRows.reduce((sum, row) => sum + row.profit, 0) > 0 ? "text-profit" : allRows.reduce((sum, row) => sum + row.profit, 0) < 0 ? "text-loss" : "" },
        { label: "Trades (Today)", value: String(rows.length) },
        { label: "Win / Loss", value: <><span className="text-profit">{allWins}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{allLosses}</span></> },
        { label: "Win Rate", value: `${winRate.toFixed(1)}%`, tone: allRows.length ? "text-profit" : "" },
        { label: "Profit / Loss ($)", value: <><span className="text-profit">{formatMoney(totalWins)}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{formatMoney(totalLosses)}</span></> },
      ].map(({ label, value, tone = "" }) => <div key={label} className="min-w-0 rounded-lg border border-border bg-card px-3 py-2"><p className="text-xs text-muted-foreground">{label}</p><p className={cn("mt-1 truncate text-base font-semibold tabular-nums", tone)}>{value}</p></div>)}
    </div>

    <div className="grid gap-2">
      <label className="grid grid-cols-[150px_1fr] items-center gap-2 rounded-lg border border-profit/50 bg-profit/5 p-2.5 max-sm:grid-cols-1"><span className="text-sm font-semibold">Strategy To Remember</span><input value={day.strategy} onChange={(e) => updateDay((current) => ({ ...current, strategy: e.target.value }))} placeholder="Enter key strategy / notes to remember..." className="min-w-0 rounded-md border border-profit/40 bg-background/60 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-profit" /></label>
      <div className="grid grid-cols-[150px_1fr] gap-2 rounded-lg border border-loss/30 bg-loss/5 p-2.5 max-sm:grid-cols-1"><span className="pt-1 text-sm font-semibold">Today's Mistakes</span><div className="flex flex-wrap gap-1.5">{mistakes.map((item) => <button key={item} onClick={() => toggle("selectedMistakes", item)} className={cn("rounded-full border px-3 py-1 text-xs transition", day.selectedMistakes.includes(item) ? "border-loss bg-loss/20 text-white" : "border-border bg-card hover:border-loss/60")}>{item}</button>)}</div></div>
      <div className="grid grid-cols-[150px_1fr] gap-2 rounded-lg border border-info/30 bg-info/5 p-2.5 max-sm:grid-cols-1"><span className="pt-1 text-sm font-semibold">Followed Rules Today</span><div className="flex flex-wrap gap-1.5">{rules.map((item) => <button key={item} onClick={() => toggle("selectedRules", item)} className={cn("rounded-full border px-3 py-1 text-xs transition", day.selectedRules.includes(item) ? "border-info bg-info/20 text-white" : "border-border bg-card hover:border-info/60")}>{item}</button>)}</div></div>
    </div>

    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3 py-2"><div className="flex items-center gap-2"><h2 className="text-sm font-semibold">Today's Trades</h2><span className="text-[11px] text-muted-foreground">{date}</span></div><button onClick={addRow} className="flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"><Plus className="size-3.5" /> Add Row</button></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1500px] border-collapse text-xs">
        <thead className="bg-background/70 text-info"><tr>{["No.","Buy/Sell","Stock","Time","QTY","Entry Price","S / L","T / P","Session","Profit","Reason","Confirmation","Correction","Exit",""].map((item) => <th key={item} className="whitespace-nowrap border-b border-border px-2 py-2 text-left font-semibold">{item}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id} className="border-b border-border/70 last:border-0 hover:bg-background/40">
          <td className="px-2 py-1.5 text-muted-foreground">{index + 1}</td>
          <td className="w-24 px-1"><Select label={`Trade side ${row.id}`} value={row.side} onChange={(value) => updateRow(row.id,"side",value)} options={["Buy","Sell"]} /></td>
          <td className="w-28 px-1"><EditableCell label={`Stock ${row.id}`} value={row.symbol} onChange={(value) => updateRow(row.id,"symbol",value)} /></td>
          <td className="w-28 px-1"><EditableCell label={`Time ${row.id}`} value={row.time} onChange={(value) => updateRow(row.id,"time",value)} /></td>
          <td className="w-20 px-1"><EditableCell label={`Quantity ${row.id}`} value={row.qty} numeric onChange={(value) => updateRow(row.id,"qty",value)} /></td>
          <td className="w-24 px-1"><EditableCell label={`Entry price ${row.id}`} value={row.entry} numeric onChange={(value) => updateRow(row.id,"entry",value)} /></td>
          <td className="w-24 px-1"><EditableCell label={`Stop loss ${row.id}`} value={row.sl} numeric onChange={(value) => updateRow(row.id,"sl",value)} /></td>
          <td className="w-24 px-1"><EditableCell label={`Take profit ${row.id}`} value={row.tp} numeric onChange={(value) => updateRow(row.id,"tp",value)} /></td>
          <td className="w-24 px-1"><Select label={`Session ${row.id}`} value={row.session} onChange={(value) => updateRow(row.id,"session",value)} options={["", "India", "Tokyo", "Asia", "London", "New York"]} /></td>
          <td className="w-28 px-1"><input aria-label={`Profit ${row.id}`} type="number" step="any" value={row.profit || ""} onChange={(e) => updateRow(row.id,"profit",e.target.value)} className={cn("w-full min-w-20 rounded border border-transparent bg-transparent px-2 py-1.5 text-right text-xs font-semibold tabular-nums outline-none focus:border-input focus:bg-background", row.profit < 0 ? "text-loss" : "text-profit")} /></td>
          <td className="w-36 px-1"><Select label={`Reason ${row.id}`} value={row.reason} onChange={(value) => updateRow(row.id,"reason",value)} options={["", "Trend Continuation", "Level Rejection", "Pullback Entry", "News Volatility", "SL Hit", "Other"]} /></td>
          <td className="w-40 px-1"><EditableCell label={`Confirmation ${row.id}`} value={row.confirmation} onChange={(value) => updateRow(row.id,"confirmation",value)} /></td>
          <td className="w-36 px-1"><EditableCell label={`Correction ${row.id}`} value={row.correction} onChange={(value) => updateRow(row.id,"correction",value)} /></td>
          <td className="w-36 px-1"><Select label={`Exit ${row.id}`} value={row.exit} onChange={(value) => updateRow(row.id,"exit",value)} options={["", "Manual Exit", "Stop Loss Hit", "Target Hit"]} /></td>
          <td className="px-1"><button aria-label={`Remove trade ${row.id}`} onClick={() => updateDay((current) => ({ ...current, rows: current.rows.filter((item) => item.id !== row.id) }))} className="rounded p-1 text-muted-foreground hover:bg-loss/10 hover:text-loss"><Trash2 className="size-3.5" /></button></td>
        </tr>)}</tbody>
        <tfoot className="bg-background/70"><tr><td colSpan={9} className="px-3 py-2.5 font-medium">Total:</td><td className={cn("px-2 py-2.5 text-right font-semibold", todayTotal < 0 ? "text-loss" : "text-profit")}>{formatMoney(todayTotal)}</td><td colSpan={3} /><td className="px-2 py-2.5 text-right">Balance:</td><td className="px-2 py-2.5 font-semibold text-profit">{balance === null ? "—" : formatMoney(balance)}</td><td /></tr></tfoot>
      </table></div>
      {rows.length === 0 ? <div className="border-t border-border px-3 py-3 text-xs text-muted-foreground">No trades saved for this date yet. Add a row to start this day’s journal.</div> : null}
      <div className="flex items-center gap-1 border-t border-border px-3 py-2 text-[11px] text-muted-foreground"><CircleHelp className="size-3.5" /> Entries save automatically in this browser under the selected calendar date. Table scrolls horizontally on small screens.</div>
    </section>

    <section className="overflow-hidden rounded-lg border border-info/30 bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="flex items-center gap-2"><Cloud className="size-4 text-info"/><div><h2 className="text-sm font-semibold">MT5 closed trades · Supabase</h2><p className="text-[11px] text-muted-foreground">Read-only imports from your local MT5 bridge for {date}</p></div></div>
        <button type="button" onClick={() => setMt5Reload((value) => value + 1)} disabled={mt5Loading} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-alt disabled:opacity-50"><RefreshCw className={cn("size-3.5", mt5Loading && "animate-spin")}/>Refresh</button>
      </header>
      {mt5Error ? <p role="status" className="px-3 py-3 text-xs text-muted-foreground">{mt5Error}</p> : mt5Loading ? <p role="status" className="px-3 py-3 text-xs text-muted-foreground">Loading synced MT5 trades…</p> : mt5Trades.length === 0 ? <p className="px-3 py-3 text-xs text-muted-foreground">No MT5 trades were synced for this date. Start the local bridge while MT5 is open, then refresh.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-xs"><thead className="bg-background/70 text-info"><tr>{["Closed (local time)","Side","Symbol","Volume","Entry","Exit","Net P&L"].map((label)=><th key={label} className="border-b border-border px-3 py-2 text-left font-semibold">{label}</th>)}</tr></thead><tbody>{mt5Trades.map((trade)=><tr key={trade.id} className="border-b border-border/70 last:border-0"><td className="px-3 py-2">{trade.closed_at ? new Date(trade.closed_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "—"}</td><td className="px-3 py-2 capitalize">{trade.side}</td><td className="px-3 py-2 font-medium">{trade.symbol}</td><td className="px-3 py-2">{trade.quantity ?? "—"}</td><td className="px-3 py-2">{trade.entry_price ?? "—"}</td><td className="px-3 py-2">{trade.exit_price ?? "—"}</td><td className={cn("px-3 py-2 font-semibold tabular-nums",Number(trade.pnl)>0?"text-profit":Number(trade.pnl)<0?"text-loss":"")}>{Number(trade.pnl ?? 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>)}</tbody><tfoot className="bg-background/70"><tr><td colSpan={6} className="px-3 py-2 font-medium">Net P&L · {mt5Trades.length} closed {mt5Trades.length===1?"trade":"trades"}</td><td className="px-3 py-2 font-semibold tabular-nums">{mt5Trades.reduce((sum,trade)=>sum+Number(trade.pnl||0),0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr></tfoot></table></div>}
    </section>

    {clearAllOpen && <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"><section role="dialog" aria-modal="true" aria-labelledby="clear-journal-title" className="w-full max-w-sm rounded-lg border border-border bg-card p-5 shadow-2xl"><div className="flex items-center justify-between gap-3"><h3 id="clear-journal-title" className="font-semibold">Clear all journal data?</h3><button onClick={() => setClearAllOpen(false)} aria-label="Close" className="rounded-md p-1 text-muted-foreground hover:bg-surface-alt"><X className="size-4"/></button></div><p className="mt-2 text-sm text-muted-foreground">This removes every saved journal day from this browser, including the sample template. This can’t be undone.</p><div className="mt-5 flex justify-end gap-2"><button onClick={() => setClearAllOpen(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button><button onClick={clearAll} className="rounded-md bg-loss px-3 py-2 text-sm font-semibold text-white">Clear all data</button></div></section></div>}
  </div>;
}
