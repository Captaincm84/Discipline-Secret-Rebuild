import {useDemo,demoJournal} from "./demo";
import { tradingDayKey } from "./journal-day";
import { mt5UtcTime } from "./mt5-time";
import { useAccountWorkspace } from "./account-workspace";
import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { JOURNAL_CHANGED_EVENT, isJournalTradeEntered, localDateKey, readJournalStore, sampleClearedForUser, type JournalTrade } from "@/lib/journal-store";
import { withJournalSample } from "@/lib/journal-sample";
import { startSerialPolling } from "@/lib/mt5-polling";
import { isSupabaseConfigured, supabaseAuth, supabaseRest } from "@/lib/supabase";

export type JournalSource = "manual" | "mt5";
export const JOURNAL_SOURCE_KEY = "discipline-secrets.journal-source.v1";
export const JOURNAL_RESET_KEY = "discipline-secrets.journal-reset-time.v1";
export const JOURNAL_PREFERENCES_CHANGED = "discipline-journal-preferences-changed";
const MT5_INTERVAL_KEY = "discipline-secrets.mt5-refresh-seconds.v1";
export const MT5_INTERVAL_OPTIONS = [15, 30, 60, 120] as const;
function readMT5Interval() {
  try {
    const value = Number(localStorage.getItem(MT5_INTERVAL_KEY));
    return MT5_INTERVAL_OPTIONS.includes(value as typeof MT5_INTERVAL_OPTIONS[number]) ? value : 30;
  } catch { return 30; }
}
const JOURNAL_DETAILS_KEY = "discipline-secrets.journal-details.v1";
type TradeDetails = Partial<Pick<JournalTrade, "reason" | "confirmation" | "correction">>;
type JournalDetails = { balances: Record<string, string>; trades: Record<string, TradeDetails> };
function readDetails(): JournalDetails {
  try { return JSON.parse(localStorage.getItem(JOURNAL_DETAILS_KEY) || '{"balances":{},"trades":{}}') as JournalDetails; }
  catch { return { balances: {}, trades: {} }; }
}
function writeDetails(details: JournalDetails) {
  localStorage.setItem(JOURNAL_DETAILS_KEY, JSON.stringify(details));
  window.dispatchEvent(new Event(JOURNAL_CHANGED_EVENT));
}
export const RESET_TIME_OPTIONS = ["00:00", "02:30", "03:30", "04:30"] as const;

type StoredTrade = { broker_time_offset_seconds?: number; id: string; symbol: string; side: "buy" | "sell" | "long" | "short"; quantity: number | string | null; entry_price: number | string | null; exit_price: number | string | null; stop_loss: number | string | null; take_profit: number | string | null; trading_session: string | null; pnl: number | string | null; opened_at: string | null; closed_at: string | null; reason: string | null; confirmation: string | null; correction: string | null; exit_type: string | null };
type StoredAccount = { id: string; account_label: string; initial_balance: number | string | null; current_balance: number | string | null; equity: number | string | null; currency: string | null; mt5_login: string | null; mt5_server: string | null; last_sync_at: string | null; trade_revision?: string | null; snapshot_sync?: string | null };
export type JournalReportEntry = { date: string; trade: JournalTrade; isSample?: boolean; openedAt?: string; closedAt?: string; entryDay?: string; strategy?: string };

export function readJournalSource(): JournalSource {
  try { return localStorage.getItem(JOURNAL_SOURCE_KEY) === "mt5" ? "mt5" : "manual"; } catch { return "manual"; }
}
export function readJournalResetTime(): string {
  try { const value = localStorage.getItem(JOURNAL_RESET_KEY); return RESET_TIME_OPTIONS.includes(value as typeof RESET_TIME_OPTIONS[number]) ? value! : "00:00"; } catch { return "00:00"; }
}
function emitPreferencesChanged() { window.dispatchEvent(new Event(JOURNAL_PREFERENCES_CHANGED)); }
export function getJournalDayKey(date: Date, resetTime = readJournalResetTime()): string {
  return tradingDayKey(date, resetTime);
}
function numericText(value: number | string | null): string { return value === null || value === "" ? "" : String(value); }
function stableNumericId(value: string): number { return Math.abs(Array.from(value).reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) | 0, 7)); }
export function sessionAt(date: Date): string {
  const hourIn = (timeZone: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(date));
  if (hourIn("America/New_York") >= 8 && hourIn("America/New_York") < 17) return "New York";
  if (hourIn("Europe/London") >= 8 && hourIn("Europe/London") < 17) return "London";
  if (hourIn("Asia/Tokyo") >= 9 && hourIn("Asia/Tokyo") < 18) return "Tokyo";
  return "";
}
export function sessionFromLocalTime(time: string, day: string): string {
  const match = time.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return "";
  const rawHour=Number(match[1]); const minute=Number(match[2]);
  if(minute>59||rawHour>23||(match[3]&&(rawHour<1||rawHour>12)))return "";
  const hour=match[3]?rawHour%12+(match[3].toUpperCase()==="PM"?12:0):rawHour;
  const date = new Date(`${day}T${String(hour).padStart(2, "0")}:${match[2]}:00`);
  return Number.isFinite(date.getTime()) ? sessionAt(date) : "";
}
function toReportEntry(row: StoredTrade, resetTime: string): JournalReportEntry | null {
  row = {...row,opened_at:mt5UtcTime(row.opened_at,row.broker_time_offset_seconds),closed_at:mt5UtcTime(row.closed_at,row.broker_time_offset_seconds)};
  if (!row.closed_at) return null;
  const closed = new Date(row.closed_at);
  if (!Number.isFinite(closed.getTime())) return null;
  const timeFormat = (d:Date)=>d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  const opened=row.opened_at?new Date(row.opened_at):null;
  const time=opened&&Number.isFinite(opened.getTime())?timeFormat(opened):"";
  const exitTime=timeFormat(closed);
  return { date: getJournalDayKey(closed, resetTime), openedAt: row.opened_at || undefined, closedAt: row.closed_at || undefined, entryDay: row.opened_at && Number.isFinite(Date.parse(row.opened_at)) ? getJournalDayKey(new Date(row.opened_at), resetTime) : undefined, trade: {
    id: stableNumericId(row.id), side: row.side === "buy" || row.side === "long" ? "Buy" : "Sell", symbol: row.symbol,
    time, exitTime, qty: numericText(row.quantity), entry: numericText(row.entry_price), exitPrice: numericText(row.exit_price), sl: numericText(row.stop_loss), tp: numericText(row.take_profit),
    session: row.opened_at && Number.isFinite(new Date(row.opened_at).getTime()) ? sessionAt(new Date(row.opened_at)) : row.trading_session || "", profit: Number(row.pnl) || 0, reason: row.reason || "", confirmation: row.confirmation || "",
    correction: row.correction || "", exit: row.exit_type || "",
  } };
}

function useJournalReportState() {
  const workspace = useAccountWorkspace();
  const [source, setSource] = useState<JournalSource>(workspace.data.source || "manual");
  const [resetTime, setResetTime] = useState(() => workspace.data.journalResetTime || readJournalResetTime());
  const [manualVersion, setManualVersion] = useState(0);
  const [details, setDetails] = useState(readDetails);
  const [intervalSeconds, setIntervalSeconds] = useState(readMT5Interval);
  const [userId, setUserId] = useState(() => supabaseAuth.readSession()?.user.id || "");
  const [cloudTrades, setCloudTrades] = useState<StoredTrade[]>([]);
  const [cloudAccount, setCloudAccount] = useState<StoredAccount | null>(null);
  const [mt5Accounts, setMt5Accounts] = useState<StoredAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState(workspace.data.accountId || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const nextSource = workspace.data.source || "manual";
    const nextAccount = workspace.data.accountId || "";
    setSource(nextSource);
    setSelectedAccountId(nextAccount);
  }, [workspace.data.source, workspace.data.accountId]);

  useEffect(() => {
    const next = workspace.data.journalResetTime;
    if (!next || !RESET_TIME_OPTIONS.includes(next as typeof RESET_TIME_OPTIONS[number])) return;
    try { localStorage.setItem(JOURNAL_RESET_KEY, next); } catch { /* Use the saved account value for this session. */ }
    setResetTime(next);
  }, [workspace.data.journalResetTime]);

  useEffect(() => {
    const syncPreferences = () => { setResetTime(readJournalResetTime()); setIntervalSeconds(readMT5Interval()); };
    const refreshManual = () => { setManualVersion((value) => value + 1); setDetails(readDetails()); };
    window.addEventListener(JOURNAL_PREFERENCES_CHANGED, syncPreferences);
    window.addEventListener("storage", syncPreferences);
    window.addEventListener(JOURNAL_CHANGED_EVENT, refreshManual);
    return () => { window.removeEventListener(JOURNAL_PREFERENCES_CHANGED, syncPreferences); window.removeEventListener("storage", syncPreferences); window.removeEventListener(JOURNAL_CHANGED_EVENT, refreshManual); };
  }, []);

  useEffect(() => {
    const onAuth = () => setUserId(supabaseAuth.readSession()?.user.id || "");
    window.addEventListener("discipline-auth-changed", onAuth);
    window.addEventListener("storage", onAuth);
    return () => { window.removeEventListener("discipline-auth-changed", onAuth); window.removeEventListener("storage", onAuth); };
  }, []);

  useEffect(() => {
    setCloudTrades([]); setCloudAccount(null); setMt5Accounts([]); setError(""); setLoading(false);
  }, [source, userId]);

  useEffect(() => {
    if (source !== "mt5") return;
    if (!isSupabaseConfigured || !userId) { setError("Sign in to Supabase to load MT5 trades."); return; }
    const controller = new AbortController();
    let inFlight = false;
    let lastLoadedSync: string | null | undefined;
    let hasLoaded = false;
    const active = () => !controller.signal.aborted && supabaseAuth.readSession()?.user.id === userId;
    const load = async () => {
      if (inFlight || !active()) return;
      inFlight = true; setLoading(true);
      const options = { signal: controller.signal };
      try {
        const accountRows = await supabaseRest<StoredAccount[]>(`api_connections?select=id,account_label,initial_balance,current_balance,equity,currency,mt5_login,mt5_server,last_sync_at,trade_revision:mt5_snapshot->>closed_trades_revision,snapshot_sync:mt5_snapshot->>completed_sync_at&user_id=eq.${encodeURIComponent(userId)}&provider=eq.MT5&order=last_sync_at.desc.nullslast,id.asc`, options);
        const validAccounts = accountRows.filter(row => row.account_label && row.mt5_login && row.mt5_server);
        const account = (selectedAccountId ? validAccounts.find(row => row.id === selectedAccountId) : validAccounts[0]) || null;
        if (!active()) return;
        setMt5Accounts(validAccounts);
        if (!account) { setCloudTrades([]); setCloudAccount(null); setError(selectedAccountId ? "Selected MT5 account is unavailable." : "Connect MT5 to begin syncing."); return; }
        // Modern connector publishes a revision only when trade history changes.
        // A legacy bridge updates last_sync_at without the snapshot: fall back to that watermark.
        const syncStamp = account?.last_sync_at;
        const revision = account?.trade_revision && syncStamp && account.snapshot_sync &&
          Date.parse(syncStamp) === Date.parse(account.snapshot_sync)
          ? `${account.id}:${account.trade_revision}` : `${account.id}:${syncStamp || ""}`;
        if (!hasLoaded || !revision || revision !== lastLoadedSync) {
          const all: StoredTrade[] = [];
          const pageSize = 1000;
          for (let offset = 0; offset < 50000 && active(); offset += pageSize) {
            const query = `trades?select=id,symbol,side,quantity,entry_price,exit_price,stop_loss,take_profit,trading_session,pnl,opened_at,closed_at,broker_time_offset_seconds,reason,confirmation,correction,exit_type&user_id=eq.${encodeURIComponent(userId)}&source=eq.mt5_bridge&mt5_account_label=eq.${encodeURIComponent(account.account_label)}&closed_at=not.is.null&order=closed_at.desc,id.asc&limit=${pageSize}`;
            const page = await supabaseRest<StoredTrade[]>(query, { ...options, headers: { Range: `${offset}-${offset + pageSize - 1}` } });
            all.push(...page);
            if (page.length < pageSize) break;
          }
          if (!active()) return;
          setCloudTrades(all);
          lastLoadedSync = revision;
          hasLoaded = true;
        }
        setCloudAccount(account);
        setError("");
      } catch (cause) {
        // Keep last good data visible during transient outages.
        if (active()) setError(cause instanceof Error ? cause.message : "MT5 trades could not be loaded from Supabase.");
      } finally {
        inFlight = false;
        if (active()) setLoading(false);
      }
    };
    const stop = startSerialPolling(load, intervalSeconds * 1000);
    const resume = () => { if (document.visibilityState !== "hidden") void load(); };
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => { controller.abort(); stop(); window.removeEventListener("focus", resume); window.removeEventListener("online", resume); document.removeEventListener("visibilitychange", resume); };
  }, [source, userId, intervalSeconds, selectedAccountId]);

  const selectMt5Account = (id: string) => { if (id === selectedAccountId) return; setCloudTrades([]); setCloudAccount(null); setSelectedAccountId(id); workspace.update({ accountId: id }); setError(""); };

  const setJournalSource = (next: JournalSource) => {
    setSource(next); workspace.update({ source: next }); emitPreferencesChanged();
  };
  const setJournalResetTime = (next: string) => {
    if (!RESET_TIME_OPTIONS.includes(next as typeof RESET_TIME_OPTIONS[number])) return;
    try { localStorage.setItem(JOURNAL_RESET_KEY, next); } catch { /* Keep the selected boundary for this page session. */ }
    setResetTime(next); workspace.update({ journalResetTime: next }); emitPreferencesChanged();
  };
  const setRefreshInterval = (seconds: number) => {
    if (!MT5_INTERVAL_OPTIONS.includes(seconds as typeof MT5_INTERVAL_OPTIONS[number])) return;
    try { localStorage.setItem(MT5_INTERVAL_KEY, String(seconds)); } catch { /* Current session still works. */ }
    setIntervalSeconds(seconds);
  };
  const entries = useMemo<JournalReportEntry[]>(() => {
    if (source === "mt5") return cloudTrades
      .map((row) => ({ row, closedAt: Date.parse(row.closed_at ?? "") }))
      .filter(({ closedAt }) => Number.isFinite(closedAt))
      .sort((a, b) => a.closedAt - b.closedAt || a.row.id.localeCompare(b.row.id))
      .map(({ row }):JournalReportEntry|null => { const entry = toReportEntry(row, resetTime); return entry ? { ...entry, strategy:workspace.data.dailyStrategies?.[entry.date]||entry.strategy, trade: { ...entry.trade, ...details.trades[`${supabaseAuth.readSession()?.user.id}:${row.id}`] } } : null; })
      .filter((row): row is JournalReportEntry => row !== null);
    const stored = readJournalStore();
    const display = withJournalSample(stored, sampleClearedForUser(supabaseAuth.readSession()?.user.id || "local", stored.samplesCleared));
    return Object.entries(display.days).flatMap(([date, day]) => day.rows.filter(isJournalTradeEntered).map((trade) => ({ date, isSample: Boolean(day.isSample), strategy: workspace.data.dailyStrategies?.[date]||day.strategy, trade: {...trade, session: sessionFromLocalTime(trade.time,date) || trade.session} }))).sort((a, b) => a.date.localeCompare(b.date));
  }, [source, resetTime, cloudTrades, manualVersion, details, workspace.data.dailyStrategies]);
  const storedDays = readJournalStore().days;
  const realBalance = Object.values(storedDays).filter(day=>!day.isSample).map(day=>Number(day.initialBalance)).find(value=>Number.isFinite(value)&&value>0);
  const sampleBalance = entries.some(entry=>entry.isSample) ? 5000 : null;
  const initialBalance = source === "manual" ? realBalance ?? sampleBalance : cloudAccount?.initial_balance === null || cloudAccount?.initial_balance === undefined ? null : Number(cloudAccount.initial_balance);
  const currentBalance = source === "mt5" && cloudAccount?.current_balance !== null && cloudAccount?.current_balance !== undefined ? Number(cloudAccount.current_balance) : null;
  const currency = source === "mt5" ? cloudAccount?.currency || "" : "INR";
  const balanceKey = `${supabaseAuth.readSession()?.user.id || "local"}:${source}:${source === "mt5" ? `${cloudAccount?.mt5_login || ""}:${cloudAccount?.mt5_server || ""}` : "manual"}`;
  const savedBalance = details.balances[balanceKey];
  const saveInitialBalance = (value: string) => { const next = readDetails(); next.balances[balanceKey] = value; writeDetails(next); setDetails(next); };
  const updateTradeDetails = (id: number, change: TradeDetails) => {
    const row = cloudTrades.find((item) => stableNumericId(item.id) === id);
    const user = supabaseAuth.readSession()?.user.id;
    if (!row || !user) return;
    const key = `${user}:${row.id}`; const next = readDetails();
    next.trades[key] = { ...next.trades[key], ...change }; writeDetails(next); setDetails(next);
  };
  return { mt5Accounts, selectedAccountId, selectMt5Account, mt5Account: cloudAccount, source, setSource: setJournalSource, resetTime, setResetTime: setJournalResetTime, entries, cloudTradeCount: cloudTrades.length, initialBalance: savedBalance !== undefined ? (savedBalance.trim() && Number.isFinite(Number(savedBalance)) ? Number(savedBalance) : null) : initialBalance, savedInitialBalance: savedBalance, saveInitialBalance, updateTradeDetails, currentBalance, currency, accountSyncedAt: cloudAccount?.last_sync_at ?? null, loading, error, intervalSeconds, setRefreshInterval };
}

const JournalReportContext = createContext<ReturnType<typeof useJournalReportState> | null>(null);
function ActualJournalReportProvider({children}:{children:ReactNode}) {
 const value=useJournalReportState();
 return createElement(JournalReportContext.Provider,{value},children);
}
function DemoJournalReportProvider({children}:{children:ReactNode}) {
 const [sample]=useState(demoJournal);
 const entries=useMemo(()=>Object.entries(sample.days).flatMap(([date,day])=>day.rows.map(trade=>({date,trade,isSample:true,strategy:day.strategy}))),[sample]);
 const value={source:"manual" as const,entries,selectedAccountId:"",mt5Account:null,mt5Accounts:[],initialBalance:5000,savedInitialBalance:"5000",currentBalance:5000+entries.reduce((sum,e)=>sum+e.trade.profit,0),currency:"USD",loading:false,error:"",accountSyncedAt:null,cloudTradeCount:0,resetTime:"00:00",intervalSeconds:15,setRefreshInterval:()=>{},setSource:()=>{},selectMt5Account:()=>{},saveInitialBalance:()=>{},updateTradeDetails:()=>{},setResetTime:()=>{}};
 return createElement(JournalReportContext.Provider,{value},children);
}
export function JournalReportProvider({children}:{children:ReactNode}) {
 const {demo}=useDemo();
 return createElement(demo?DemoJournalReportProvider:ActualJournalReportProvider,null,children);
}
export function useJournalReport() {
  const value = useContext(JournalReportContext);
  if (!value) throw new Error("JournalReportProvider is missing.");
  return value;
}
