import type {HintProfile} from "./hint-rules";
import {useTrackerAccess,requestTrackerAccess} from "./tracker-access";
import {hasTrackerChanges,withoutTrackerChanges} from "./tracker-trial";
import {useDemo,demoWorkspace} from "./demo";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { isSupabaseConfigured, supabaseAuth, supabaseRest } from "./supabase";
import type { PaperLedger } from "./paper-ledger";
import type { PaperLimits } from "./paper-limits";
import type { PaperLimitOrder } from "./paper-limit-orders";
import type { DecisionRecord } from "./decision-journal";
import type { PortfolioLimits } from "./portfolio-limits";
import type { MarketEvent } from "./market-events";
import type { ForwardEvaluation } from "./forward-evaluation";

type Workspace = {
  hintProfiles?:Record<string,HintProfile>;
  watchlist?:Array<{id:string;symbol:string;market:"India"|"US Stocks"|"Forex"|"Crypto";group:string}>;
  paperLedgers?: Record<string, PaperLedger>;
  paperTradeGuards?: Record<string, { entry: number; quantity: number; stop: number; target: number; side?: "Buy" | "Sell"; replayTime?: string }>;
  paperPendingEntries?: Record<string, { entry: number; stop: number; target: number; quantity: number; kind: "Limit" | "Stop"; side?: "Buy" | "Sell"; replayTime?: string }>;
  paperLimits?: PaperLimits;
  paperLimitOrders?: Record<string, PaperLimitOrder[]>;
  decisionRecords?: DecisionRecord[];
  forwardEvaluations?: Record<string,ForwardEvaluation>;
  portfolioLimits?: PortfolioLimits;
  marketEvents?: MarketEvent[];
  source?: "manual" | "mt5";
  accountId?: string;
  journalResetTime?: string;
  dailyStrategies?: Record<string,string>;
  tasks?: unknown[];
  habits?: unknown[];
  water?: Record<string, { count: number; goal: number; unit?: "glasses" | "litres" }>;
  exercise?: Record<string, number>;
  exerciseActivities?: Record<string, string[]>;
};
const key = (id: string) => `discipline.workspace.v1:${id}`;
const pendingKey = (id: string) => `discipline.workspace.pending.v1:${id}`;
function read(id: string, pending = false): Workspace {
  try { return JSON.parse(localStorage.getItem(pending ? pendingKey(id) : key(id)) || "{}"); } catch { return {}; }
}
function write(id: string, value: Workspace, pending = false) {
  try { localStorage.setItem(pending ? pendingKey(id) : key(id), JSON.stringify(value)); } catch { /* Browser storage may be unavailable. */ }
  if (!pending) {
    window.dispatchEvent(new Event("discipline-workspace-changed"));
    window.dispatchEvent(new Event("discipline-todo-changed"));
  }
}
type SettingsRow = { journal_preferences: Record<string, unknown> | null };
async function settings(id: string) {
  const query = `user_settings?select=journal_preferences&user_id=eq.${encodeURIComponent(id)}&limit=1`;
  let rows = await supabaseRest<SettingsRow[]>(query);
  if (!rows.length) {
    await supabaseRest("user_settings?on_conflict=user_id", {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: id }),
    });
    rows = await supabaseRest<SettingsRow[]>(query);
  }
  if (!rows.length) throw new Error("Account settings could not be loaded.");
  return rows[0].journal_preferences || {};
}
let writes: Promise<unknown> = Promise.resolve();
function flush(id: string) {
  const operation = writes.catch(() => {}).then(async () => {
    if (supabaseAuth.readSession()?.user.id !== id) return;
    let patch = read(id, true);
    if(hasTrackerChanges(patch)){
      try{const access=await requestTrackerAccess(false);if(!access.allowed)patch=withoutTrackerChanges(patch);}
      catch{patch=withoutTrackerChanges(patch);} // Keep tracker edits queued; unrelated settings can still sync.
    }
    if (!Object.keys(patch).length) return;
    const prefs = await settings(id);
    const previous = (prefs.disciplineWorkspace || {}) as Workspace;
    const rows = await supabaseRest<SettingsRow[]>(`user_settings?user_id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ journal_preferences: { ...prefs, disciplineWorkspace: { ...previous, ...patch } }, updated_at: new Date().toISOString() }),
    });
    if (!rows.length) throw new Error("Account settings were not saved.");
    const remaining = read(id, true);
    for (const field of Object.keys(patch) as Array<keyof Workspace>) {
      if (JSON.stringify(remaining[field]) === JSON.stringify(patch[field])) delete remaining[field];
    }
    write(id, remaining, true);
  });
  writes = operation;
  return operation;
}
type Context = { data: Workspace; update: (patch: Partial<Workspace>) => void };
const WorkspaceContext = createContext<Context>({ data: {}, update: () => {} });
function ActualAccountWorkspaceProvider({ children }: { children: ReactNode }) {
  const tracker=useTrackerAccess();
  const id = supabaseAuth.readSession()?.user.id || "local";
  const [data, setData] = useState<Workspace>(() => read(id));
  const current = useRef(data);
  const mutationVersion = useRef(0);
  const [ready, setReady] = useState(false);
  const [warning, setWarning] = useState("");
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      const version = mutationVersion.current;
      try {
        let next = read(id);
        if (isSupabaseConfigured && id !== "local") {
          try {
            await flush(id);
            const prefs = await settings(id);
            let cloud = prefs.disciplineWorkspace as Workspace | undefined;
            if (!cloud) {
              // Earlier versions stored the workspace in preferences.
              try {
                const old = await supabaseRest<Array<{ preferences: { disciplineWorkspace?: Workspace } }>>(`user_settings?select=preferences&user_id=eq.${encodeURIComponent(id)}&limit=1`);
                cloud = old[0]?.preferences?.disciplineWorkspace;
              } catch { /* Older accounts may not have that column. */ }
            }
            next = { ...(cloud || next), ...read(id, true) };
            if (!prefs.disciplineWorkspace && Object.keys(next).length) {
              write(id, { ...next, ...read(id, true) }, true);
            }
            await flush(id);
            if (active) setWarning("");
          } catch {
            next = { ...next, ...read(id, true) };
            if (active) setWarning("Account sync is temporarily unavailable. Your changes are kept on this device and will retry.");
          }
        }
        if (!active || version !== mutationVersion.current) return;
        if (JSON.stringify(current.current) !== JSON.stringify(next)) {
          current.current = next; setData(next); write(id, next);
        }
        setReady(true);
      } finally {
        inFlight = false;
      }
    };
    void load();
    const retry = () => {
      if (!isSupabaseConfigured || id === "local") return;
      if (document.visibilityState === "hidden") return;
      void load();
    };
    window.addEventListener("online", retry);
    window.addEventListener("focus", retry);
    document.addEventListener("visibilitychange", retry);
    const timer = window.setInterval(retry, 15000);
    return () => { active = false; window.removeEventListener("online", retry); window.removeEventListener("focus", retry); document.removeEventListener("visibilitychange", retry); window.clearInterval(timer); };
  }, [id]);
  const update = (patch: Partial<Workspace>) => {
    if(hasTrackerChanges(patch)&&!tracker.allowed)patch=withoutTrackerChanges(patch);
    if(!Object.keys(patch).length)return;
    mutationVersion.current++;
    const next = { ...current.current, ...patch };
    current.current = next; setData(next); write(id, next);
    if (isSupabaseConfigured && id !== "local") {
      write(id, { ...read(id, true), ...patch }, true);
      void flush(id).then(() => setWarning("")).catch(() => setWarning("Account sync is temporarily unavailable. Your changes are kept on this device and will retry."));
    }
  };
  if (!ready) return <p className="p-4 text-sm">Loading your saved preferences…</p>;
  return <WorkspaceContext.Provider value={{ data, update }}>{warning && <p role="status" className="bg-warning/15 p-2 text-sm">{warning}</p>}{children}</WorkspaceContext.Provider>;
}
export function useAccountWorkspace() { return useContext(WorkspaceContext); }
export function readWorkspaceTasks<T>() {
  const id = supabaseAuth.readSession()?.user.id || "local";
  return (read(id).tasks || []) as T[];
}

export function AccountWorkspaceProvider({children}:{children:ReactNode}) {
 const {demo}=useDemo();
 const [sample]=useState(demoWorkspace);
 return demo?<WorkspaceContext.Provider value={{data:sample,update:()=>{}}}>{children}</WorkspaceContext.Provider>:<ActualAccountWorkspaceProvider>{children}</ActualAccountWorkspaceProvider>;
}
