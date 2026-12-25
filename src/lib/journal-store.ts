export type JournalTrade = { id: number; side: "Buy" | "Sell"; symbol: string; time: string; exitTime?: string; qty: string; entry: string; exitPrice?: string; sl: string; tp: string; session: string; profit: number; reason: string; confirmation: string; correction: string; exit: string };
export type JournalDayData = { rows: JournalTrade[]; strategy: string; selectedMistakes: string[]; selectedRules: string[]; initialBalance: string; isSample?: boolean };
export type JournalStoreData = { days: Record<string, JournalDayData>; samplesCleared: boolean };
export const JOURNAL_STORAGE_KEY = "discipline-secrets.journal-days.v2";
export const JOURNAL_CHANGED_EVENT = "discipline-journal-changed";
export const TODO_CHANGED_EVENT = "discipline-todo-changed";
export const emptyJournalDay = (): JournalDayData => ({ rows: [], strategy: "", selectedMistakes: [], selectedRules: [], initialBalance: "" });
export const isJournalTradeEntered = (trade: JournalTrade) => Boolean(trade.symbol.trim() || trade.time.trim() || trade.exitTime?.trim() || trade.qty.trim() || trade.entry.trim() || trade.exitPrice?.trim() || trade.sl.trim() || trade.tp.trim() || trade.session.trim() || trade.reason.trim() || trade.confirmation.trim() || trade.correction.trim() || trade.exit.trim() || trade.profit !== 0);
export function readJournalStore(): JournalStoreData {
  try {
    const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as JournalStoreData;
      if (parsed?.days && typeof parsed.days === "object") return { days: parsed.days, samplesCleared: parsed.samplesCleared === true };
    }
  } catch { /* Return the empty state when browser storage is unavailable. */ }
  return { days: {}, samplesCleared: false };
}
export function readTodoTasks<T extends { date: string }>() {
  try {
    const session = JSON.parse(localStorage.getItem("discipline-secrets.supabase-session.v1") || "null");
    const id = session?.user?.id || "local";
    const data = JSON.parse(localStorage.getItem("discipline.workspace.v1:" + id) || "{}");
    return Array.isArray(data.tasks) ? data.tasks as T[] : [];
  } catch { return [] as T[]; }
}

export const localDateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;

// Sample dismissal is scoped to the website account on this browser. Preserve the legacy dismissal once.
const SAMPLE_OWNER_KEY="discipline-secrets.sample-legacy-owner.v1";
const sampleKey=(id:string)=>"discipline-secrets.sample-dismissed.v1:"+id;
export function sampleClearedForUser(userId:string, legacy=readJournalStore().samplesCleared):boolean {
  try {
    const saved=localStorage.getItem(sampleKey(userId));
    if(saved!==null)return saved==="true";
    const owner=localStorage.getItem(SAMPLE_OWNER_KEY);
    const cleared=(!owner||owner===userId)&&legacy;
    if(!owner)localStorage.setItem(SAMPLE_OWNER_KEY,userId);
    localStorage.setItem(sampleKey(userId),String(cleared));
    return cleared;
  }catch{return legacy;}
}
export function dismissSampleForUser(userId:string){try{localStorage.setItem(sampleKey(userId),"true");}catch{}}
