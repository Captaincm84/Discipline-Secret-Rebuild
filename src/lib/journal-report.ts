import { useEffect, useMemo, useState } from "react";
import { JOURNAL_CHANGED_EVENT, isJournalTradeEntered, localDateKey, readJournalStore, type JournalTrade } from "@/lib/journal-store";
import { isSupabaseConfigured, supabaseAuth, supabaseRest } from "@/lib/supabase";

export type JournalSource = "manual" | "mt5";
export const JOURNAL_SOURCE_KEY = "discipline-secrets.journal-source.v1";
export const JOURNAL_RESET_KEY = "discipline-secrets.journal-reset-time.v1";
export const JOURNAL_PREFERENCES_CHANGED = "discipline-journal-preferences-changed";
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
export const RESET_TIME_OPTIONS = ["00:00", "02:30", "03:30"] as const;

type StoredTrade = { id: string; symbol: string; side: "buy" | "sell" | "long" | "short"; quantity: number | string | null; entry_price: number | string | null; exit_price: number | string | null; stop_loss: number | string | null; take_profit: number | string | null; trading_session: string | null; pnl: number | string | null; opened_at: string | null; closed_at: string | null; reason: string | null; confirmation: string | null; correction: string | null; exit_type: string | null };
type StoredAccount = { initial_balance: number | string | null; current_balance: number | string | null; equity: number | string | null; currency: string | null; mt5_login: string | null; mt5_server: string | null; last_sync_at: string | null };
export type JournalReportEntry = { date: string; trade: JournalTrade };

export function readJournalSource(): JournalSource {
  try { return localStorage.getItem(JOURNAL_SOURCE_KEY) === "mt5" ? "mt5" : "manual"; } catch { return "manual"; }
}
export function readJournalResetTime(): string {
  try { const value = localStorage.getItem(JOURNAL_RESET_KEY); return RESET_TIME_OPTIONS.includes(value as typeof RESET_TIME_OPTIONS[number]) ? value! : "00:00"; } catch { return "00:00"; }
}
function emitPreferencesChanged() { window.dispatchEvent(new Event(JOURNAL_PREFERENCES_CHANGED)); }
export function getJournalDayKey(date: Date, resetTime = readJournalResetTime()): string {
  const [hours, minutes] = resetTime.split(":").map(Number);
  const shifted = new Date(date);
  shifted.setMinutes(shifted.getMinutes() - hours * 60 - minutes);
  return localDateKey(shifted);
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
  const match = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return "";
  const hour = Number(match[1]) % 12 + (match[3].toUpperCase() === "PM" ? 12 : 0);
  const date = new Date(`${day}T${String(hour).padStart(2, "0")}:${match[2]}:00`);
  return Number.isFinite(date.getTime()) ? sessionAt(date) : "";
}
function toReportEntry(row: StoredTrade, resetTime: string): JournalReportEntry | null {
  if (!row.closed_at) return null;
  const closed = new Date(row.closed_at);
  if (!Number.isFinite(closed.getTime())) return null;
  const time = closed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  return { date: getJournalDayKey(closed, resetTime), trade: {
    id: stableNumericId(row.id), side: row.side === "buy" || row.side === "long" ? "Buy" : "Sell", symbol: row.symbol,
    time, qty: numericText(row.quantity), entry: numericText(row.entry_price), sl: numericText(row.stop_loss), tp: numericText(row.take_profit),
    session: row.opened_at && Number.isFinite(new Date(row.opened_at).getTime()) ? sessionAt(new Date(row.opened_at)) : row.trading_session || "", profit: Number(row.pnl) || 0, reason: row.reason || "", confirmation: row.confirmation || "",
    correction: row.correction || "", exit: row.exit_type || "",
  } };
}

export function useJournalReport() {
  const [source, setSource] = useState<JournalSource>(readJournalSource);
  const [resetTime, setResetTime] = useState(readJournalResetTime);
  const [manualVersion, setManualVersion] = useState(0);
  const [details, setDetails] = useState(readDetails);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [cloudTrades, setCloudTrades] = useState<StoredTrade[]>([]);
  const [cloudAccount, setCloudAccount] = useState<StoredAccount | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const syncPreferences = () => { setSource(readJournalSource()); setResetTime(readJournalResetTime()); };
    const refreshManual = () => { setManualVersion((value) => value + 1); setDetails(readDetails()); };
    window.addEventListener(JOURNAL_PREFERENCES_CHANGED, syncPreferences);
    window.addEventListener("storage", syncPreferences);
    window.addEventListener(JOURNAL_CHANGED_EVENT, refreshManual);
    return () => { window.removeEventListener(JOURNAL_PREFERENCES_CHANGED, syncPreferences); window.removeEventListener("storage", syncPreferences); window.removeEventListener(JOURNAL_CHANGED_EVENT, refreshManual); };
  }, []);

  useEffect(() => {
    if (source !== "mt5") { setCloudTrades([]); setCloudAccount(null); setError(""); setLoading(false); return; }
    if (!isSupabaseConfigured || !supabaseAuth.readSession()) { setCloudTrades([]); setCloudAccount(null); setError("Sign in to Supabase to load MT5 trades."); return; }
    let active = true;
    const load = async () => {
      setLoading(true); setError("");
      try {
        try {
          const accountRows = await supabaseRest<StoredAccount[]>("api_connections?select=initial_balance,current_balance,equity,currency,mt5_login,mt5_server,last_sync_at&provider=eq.MT5&status=eq.connected&order=last_sync_at.desc&limit=1");
          if (active) setCloudAccount(accountRows[0] || null);
        } catch { if (active) setCloudAccount(null); }
        const all: StoredTrade[] = [];
        const pageSize = 1000;
        for (let offset = 0; offset < 50000; offset += pageSize) {
          const query = `trades?select=id,symbol,side,quantity,entry_price,exit_price,stop_loss,take_profit,trading_session,pnl,opened_at,closed_at,reason,confirmation,correction,exit_type&source=eq.mt5_bridge&closed_at=not.is.null&order=closed_at.desc&limit=${pageSize}`;
          const page = await supabaseRest<StoredTrade[]>(query, { headers: { Range: `${offset}-${offset + pageSize - 1}` } });
          all.push(...page);
          if (page.length < pageSize) break;
        }
        if (active) setCloudTrades(all);
      } catch (cause) {
        if (active) { setCloudTrades([]); setError(cause instanceof Error ? cause.message : "MT5 trades could not be loaded from Supabase."); }
      } finally { if (active) setLoading(false); }
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 60_000);
    const onAuth = () => setRefreshVersion((value) => value + 1);
    window.addEventListener("discipline-auth-changed", onAuth);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("discipline-auth-changed", onAuth); };
  }, [source, refreshVersion]);

  const setJournalSource = (next: JournalSource) => {
    try { localStorage.setItem(JOURNAL_SOURCE_KEY, next); } catch { /* Keep the selected view for this page session. */ }
    setSource(next); emitPreferencesChanged();
  };
  const setJournalResetTime = (next: string) => {
    if (!RESET_TIME_OPTIONS.includes(next as typeof RESET_TIME_OPTIONS[number])) return;
    try { localStorage.setItem(JOURNAL_RESET_KEY, next); } catch { /* Keep the selected boundary for this page session. */ }
    setResetTime(next); emitPreferencesChanged();
  };
  const refresh = () => setRefreshVersion((value) => value + 1);
  const entries = useMemo<JournalReportEntry[]>(() => {
    if (source === "mt5") return cloudTrades.map((row) => { const entry = toReportEntry(row, resetTime); return entry ? { ...entry, trade: { ...entry.trade, ...details.trades[`${supabaseAuth.readSession()?.user.id}:${row.id}`] } } : null; }).filter((row): row is JournalReportEntry => row !== null).sort((a, b) => a.date.localeCompare(b.date) || a.trade.time.localeCompare(b.trade.time));
    return Object.entries(readJournalStore().days).filter(([, day]) => !day.isSample).flatMap(([date, day]) => day.rows.filter(isJournalTradeEntered).map((trade) => ({ date, trade }))).sort((a, b) => a.date.localeCompare(b.date));
  }, [source, resetTime, cloudTrades, manualVersion, details]);
  const initialBalance = source === "manual" ? Object.values(readJournalStore().days).map((day) => Number(day.initialBalance)).find((value) => Number.isFinite(value) && value > 0) ?? null : cloudAccount?.initial_balance === null || cloudAccount?.initial_balance === undefined ? null : Number(cloudAccount.initial_balance);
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
  return { source, setSource: setJournalSource, resetTime, setResetTime: setJournalResetTime, entries, cloudTradeCount: cloudTrades.length, initialBalance: savedBalance !== undefined ? (savedBalance.trim() && Number.isFinite(Number(savedBalance)) ? Number(savedBalance) : null) : initialBalance, savedInitialBalance: savedBalance, saveInitialBalance, updateTradeDetails, currentBalance, currency, accountSyncedAt: cloudAccount?.last_sync_at ?? null, loading, error, refresh };
}
