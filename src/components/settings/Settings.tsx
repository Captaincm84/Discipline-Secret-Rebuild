import {HintLogicPanel} from "./HintLogicPanel";
import { usePageTab } from "@/lib/page-navigation";
import {NotificationSettings} from "./NotificationSettings";
import { useTabSwipe } from "@/lib/tab-swipe";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BriefcaseBusiness, Check, ChevronRight, CircleHelp, Globe2, Link2, Mail, Save, Settings2, ShieldCheck, UserRound, WalletCards } from "lucide-react";
import { useAccess } from "@/components/access/AccessContext";
import { LockedFeature } from "@/components/access/LockedFeature";
import { isSupabaseConfigured, supabaseAuth, supabaseRest } from "@/lib/supabase";
import { useJournalReport } from "@/lib/journal-report";
import { JOURNAL_STORAGE_KEY, JOURNAL_CHANGED_EVENT, readJournalStore } from "@/lib/journal-store";
import { parseBrokerCsv, appendBrokerCsv, CSV_TEMPLATE } from "@/lib/broker-csv";

const STORAGE_KEY = "discipline-secrets.profile-settings.v1";
const timezoneOptions = [
  ["Asia/Kolkata", "India Standard Time · UTC+05:30"], ["UTC", "Coordinated Universal Time · UTC+00:00"],
  ["Asia/Dubai", "Gulf Standard Time · UTC+04:00"], ["Asia/Singapore", "Singapore Standard Time · UTC+08:00"],
  ["Europe/London", "United Kingdom · Europe/London"], ["America/New_York", "Eastern Time · America/New_York"],
  ["America/Los_Angeles", "Pacific Time · America/Los_Angeles"], ["Australia/Sydney", "Australian Eastern Time · Australia/Sydney"],
] as const;
type Tab = "Profile" | "Trading & Journal" | "Integrations" | "Notifications" | "Hint Rules";
type Values = {
  displayName: string; contactEmail: string; mobile: string; timezone: string; deliveryEmail: string;
  experience: string; markets: string[]; instruments: string[]; style: string; goal: string; challenges: string[];
  otherChallenge: string; session: string; customSession: string; currency: string;
};
const defaults: Values = {
  displayName: "Trader", contactEmail: "", mobile: "", timezone: "Asia/Kolkata", deliveryEmail: "",
  experience: "", markets: [], instruments: [], style: "", goal: "", challenges: [], otherChallenge: "",
  session: "India", customSession: "", currency: "INR",
};
function readValues(): Values {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Partial<Values>;
    const migrated = { ...defaults, ...parsed };
    if (!timezoneOptions.some(([zone]) => zone === migrated.timezone)) migrated.timezone = defaults.timezone;
    if (!migrated.deliveryEmail) migrated.deliveryEmail = migrated.contactEmail || "";
    return migrated;
  } catch { return defaults; }
}
const tabItems:Tab[]=["Profile","Trading & Journal","Integrations","Notifications","Hint Rules"];
const selectClass = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-primary";
const textClass = `${selectClass} placeholder:text-muted-foreground/70`;

function Card({ title, icon: Icon, children, className = "" }: { title: string; icon: typeof UserRound; children: ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-lg border border-border bg-card ${className}`}><header className="flex items-center gap-2 border-b border-border px-4 py-3"><Icon className="size-4 text-primary"/><h3 className="text-sm font-semibold">{title}</h3></header><div className="grid min-w-0 gap-4 p-4 sm:grid-cols-2">{children}</div></section>;
}
function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`block min-w-0 space-y-1.5 ${className}`}><span className="block text-xs font-medium text-foreground">{label}</span>{children}</label>;
}
function MultiSelect({ label, values, options, onChange }: { label: string; values: string[]; options: string[]; onChange: (next: string[]) => void }) {
  return <fieldset className="min-w-0 space-y-2"><legend className="mb-2 text-xs font-medium">{label}</legend><div className="flex flex-wrap gap-2">{options.map((option) => {
    const checked = values.includes(option);
    return <label key={option} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${checked ? "border-primary/60 bg-primary/15 text-foreground" : "border-border bg-background text-muted-foreground hover:text-foreground"}`}><input type="checkbox" className="accent-primary" checked={checked} onChange={() => onChange(checked ? values.filter((item) => item !== option) : [...values, option])}/>{option}</label>;
  })}</div></fieldset>;
}

export function Settings({ onNavigate }: { onNavigate?: (page: "Membership" | "Help & Support" | "Journal") => void }) {
  const [activeTab, setActiveTab] = usePageTab<Tab>("Settings",tabItems,() => {
    try { const requested = localStorage.getItem("discipline.settings.open-tab"); localStorage.removeItem("discipline.settings.open-tab"); if (requested === "Integrations") return requested; } catch { /* Use the default tab if browser storage is unavailable. */ }
    return "Profile";
  });
  const [saved, setSaved] = useState<Values>(readValues);
  const [values, setValues] = useState<Values>(saved);
  const [message, setMessage] = useState("");
  const report = useJournalReport();
  const [csvPreview, setCsvPreview] = useState<{ broker: string; rows: ReturnType<typeof parseBrokerCsv> } | null>(null);
  const [csvMessage, setCsvMessage] = useState("");
  const loadCsv = async (file: File | undefined, broker: string) => {
    if (!file) return;
    setCsvPreview(null); setCsvMessage("");
    try {
      if (file.size > 2_000_000) throw Error("CSV must be under 2 MB.");
      setCsvPreview({broker, rows: parseBrokerCsv(await file.text(), broker)});
    } catch (cause) { setCsvMessage(cause instanceof Error ? cause.message : "CSV could not be read."); }
  };
  const importCsv = () => {
    if (!csvPreview) return;
    try {
      const result = appendBrokerCsv(readJournalStore(), csvPreview.rows);
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(result.store));
      window.dispatchEvent(new Event(JOURNAL_CHANGED_EVENT));
      setCsvMessage(`${result.imported} closed trades imported into Manual Entry. Duplicate rows skipped.`);
      setCsvPreview(null); report.setSource("manual");
    } catch (cause) { setCsvMessage(cause instanceof Error ? cause.message : "CSV could not be imported."); }
  };
  const [lockedIntegrations, setLockedIntegrations] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(isSupabaseConfigured);
  const { isAdmin, plan, isPreview, isAccessReady } = useAccess();
  useEffect(()=>{if(isAccessReady&&activeTab==="Integrations"&&!isAdmin&&plan!=="Elite"){setActiveTab("Profile");setLockedIntegrations(true);}},[activeTab,isAdmin,plan,isAccessReady,setActiveTab]);
  const accountEmail = isSupabaseConfigured ? (supabaseAuth.readSession()?.user.email || "Not connected") : "Not connected";
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    const load = async () => {
      try {
        const user = supabaseAuth.readSession()?.user;
        if (!user) return;
        const [profiles, preferences] = await Promise.all([
          supabaseRest<Array<{ display_name: string; contact_email: string | null; mobile_number: string | null; timezone: string; delivery_email: string | null }>>(`profiles?select=display_name,contact_email,mobile_number,timezone,delivery_email&id=eq.${user.id}&limit=1`),
          supabaseRest<Array<{ trading_profile: Partial<Values>; journal_preferences: Partial<Values> }>>(`user_settings?select=trading_profile,journal_preferences&user_id=eq.${user.id}&limit=1`),
        ]);
        if (!alive) return;
        const profile = profiles[0]; const stored = preferences[0];
        const cloud = { ...saved, ...(profile ? { displayName: profile.display_name || "", contactEmail: profile.contact_email || "", mobile: profile.mobile_number || "", timezone: profile.timezone || "Asia/Kolkata", deliveryEmail: profile.delivery_email || profile.contact_email || "" } : {}), ...(stored?.trading_profile || {}), ...(stored?.journal_preferences || {}) };
        if (!timezoneOptions.some(([zone]) => zone === cloud.timezone)) cloud.timezone = "Asia/Kolkata";
        setSaved(cloud); setValues(cloud);
      } catch (cause) { if (alive) setMessage(cause instanceof Error ? `Could not load account settings: ${cause.message}` : "Could not load account settings."); }
      finally { if (alive) setLoadingAccount(false); }
    };
    void load();
    return () => { alive = false; };
  }, []);
  const update = <K extends keyof Values>(key: K, value: Values[K]) => { setValues((current) => ({ ...current, [key]: value })); setMessage(""); };
  const changed = JSON.stringify(values) !== JSON.stringify(saved);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (loadingAccount) return;
    const normalized = { ...values, displayName: values.displayName.trim(), contactEmail: values.contactEmail.trim(), deliveryEmail: values.deliveryEmail.trim() };
    try {
      if (isSupabaseConfigured) {
        const user = supabaseAuth.readSession()?.user;
        if (!user) throw new Error("Please sign in again to save settings.");
        const existing = await supabaseRest<Array<{ journal_preferences: Record<string, unknown> | null }>>(`user_settings?select=journal_preferences&user_id=eq.${user.id}&limit=1`);
        await Promise.all([
          supabaseRest(`profiles?id=eq.${user.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ display_name: normalized.displayName, contact_email: normalized.contactEmail || null, mobile_number: normalized.mobile || null, timezone: normalized.timezone, delivery_email: normalized.deliveryEmail || null, updated_at: new Date().toISOString() }) }),
          supabaseRest(`user_settings?user_id=eq.${user.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ trading_profile: { experience: normalized.experience, markets: normalized.markets, instruments: normalized.instruments, style: normalized.style, goal: normalized.goal, challenges: normalized.challenges, otherChallenge: normalized.otherChallenge }, journal_preferences: { ...(existing[0]?.journal_preferences || {}), session: normalized.session, customSession: normalized.customSession, currency: normalized.currency }, updated_at: new Date().toISOString() }) }),
        ]);
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized)); setSaved(normalized); setValues(normalized); setMessage("Changes saved.");
    } catch (cause) { setMessage(cause instanceof Error ? `Changes were not saved: ${cause.message}` : "Changes were not saved."); }
  };
  const saveBar = <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/30 px-4 py-3"><p role="status" aria-live="polite" className="min-h-4 text-xs text-muted-foreground">{message || (isSupabaseConfigured ? "Changes save to your account." : "Your changes are saved locally in this browser.")}</p><button type="submit" disabled={!changed || loadingAccount} className="inline-flex items-center gap-2 rounded-md bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"><Save className="size-4"/>{message === "Changes saved." ? <><Check className="size-4"/>Saved</> : "Save Changes"}</button></div>;

  const chooseTab=(label:Tab)=>{if (label === "Integrations" && !isAdmin && plan !== "Elite") { setLockedIntegrations(true); return; } setActiveTab(label); setMessage("");};
  const swipe=useTabSwipe(tabItems,activeTab,chooseTab);
  return <div {...swipe} className="tab-swipe-page mx-auto w-full max-w-5xl space-y-4">
    <div role="tablist" aria-label="Settings sections" className="flex w-full min-w-0 flex-nowrap gap-0.5 border-b border-border pb-2 sm:gap-2">
      {tabItems.map((label) => <button key={label} role="tab" aria-selected={activeTab === label} onClick={() => chooseTab(label)} className={`inline-flex min-w-0 flex-auto items-center justify-center whitespace-nowrap rounded-md px-1.5 py-2 text-[10px] font-medium transition-colors min-[375px]:text-[11px] sm:flex-none sm:px-3 sm:text-sm ${activeTab === label ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-surface-alt hover:text-foreground"}`}>{label}</button>)}
    </div>

    {activeTab === "Profile" && <form onSubmit={save} className="space-y-4">
      <Card title="Profile Details" icon={UserRound}>
        <Field label="Display Name"><input aria-label="Display Name" className={textClass} value={values.displayName} onChange={(e) => update("displayName", e.target.value)} maxLength={60} placeholder="Your display name"/></Field>
        <Field label="Account Email"><input aria-label="Account Email" className={`${textClass} cursor-not-allowed text-muted-foreground`} value={accountEmail} readOnly/></Field>
      </Card>
      <Card title="Contact & Preferences" icon={Globe2}>
        <Field label="Contact Email"><input aria-label="Contact Email" type="email" className={textClass} value={values.contactEmail} onChange={(e) => { const next = e.target.value; setValues((current) => ({ ...current, contactEmail: next, deliveryEmail: !current.deliveryEmail || current.deliveryEmail === current.contactEmail ? next : current.deliveryEmail })); setMessage(""); }} placeholder="Optional contact email"/></Field>
        <Field label="Mobile Number"><input aria-label="Mobile Number" type="tel" className={textClass} value={values.mobile} onChange={(e) => update("mobile", e.target.value)} placeholder="+91 98765 43210"/></Field>
        <Field label="Timezone"><select aria-label="Timezone" className={selectClass} value={values.timezone} onChange={(e) => update("timezone", e.target.value)}>{timezoneOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></Field>
        <div className="flex items-end"><button type="button" onClick={() => onNavigate?.("Help & Support")} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"><CircleHelp className="size-4"/>Help & Support<ChevronRight className="size-4"/></button></div>
      </Card>
      <Card title="Membership" icon={WalletCards}>
        <Field label="Current Plan"><input aria-label="Current Plan" className={`${textClass} cursor-not-allowed text-muted-foreground`} value={isPreview ? "Plan not connected" : plan} readOnly/></Field>
        <div className="flex items-end"><button type="button" onClick={() => onNavigate?.("Membership")} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2.5 text-sm font-medium hover:bg-surface-alt">View Plans<ChevronRight className="size-4"/></button></div>
      </Card>
      <Card title="Delivery Details" icon={Mail}>
        <Field label="Delivery Email"><input aria-label="Delivery Email" type="email" className={textClass} value={values.deliveryEmail} onChange={(e) => update("deliveryEmail", e.target.value)} placeholder="Email for digital e-book delivery"/><span className="block text-[11px] text-muted-foreground">Used for digital e-book delivery. Defaults to your contact email when provided.</span></Field>
      </Card>
      {saveBar}
    </form>}

    {activeTab === "Trading & Journal" && <form onSubmit={save} className="space-y-4">
      <Card title="Trading Profile" icon={BriefcaseBusiness}>
        <Field label="Trading Experience"><select aria-label="Trading Experience" className={selectClass} value={values.experience} onChange={(e) => update("experience", e.target.value)}><option value="">Select experience (optional)</option>{["Just starting","Under 1 year","1–3 years","3–5 years","5+ years"].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Trading Style"><select aria-label="Trading Style" className={selectClass} value={values.style} onChange={(e) => update("style", e.target.value)}><option value="">Select style (optional)</option>{["Scalping","Intraday","Swing","Positional"].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <MultiSelect label="Markets Traded" options={["Stocks","Indices","Forex","Commodity","Crypto"]} values={values.markets} onChange={(x) => update("markets", x)}/>
        <MultiSelect label="Instruments Traded" options={["Cash/Spot","Futures","Options"]} values={values.instruments} onChange={(x) => update("instruments", x)}/>
        <Field label="Main Goal" className="sm:col-span-2"><select aria-label="Main Goal" className={selectClass} value={values.goal} onChange={(e) => update("goal", e.target.value)}><option value="">Select your main goal (optional)</option>{["Build discipline","Follow my strategy","Manage risk","Review performance"].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <div className="sm:col-span-2"><MultiSelect label="Biggest Challenges" options={["Overtrading","FOMO","Revenge trading","Early exits","Moving stop-loss","Inconsistent journaling","Other"]} values={values.challenges} onChange={(next) => { update("challenges", next); if (!next.includes("Other")) update("otherChallenge", ""); }}/>{values.challenges.includes("Other") && <input aria-label="Other challenge" className={`${textClass} mt-3 sm:max-w-sm`} value={values.otherChallenge} onChange={(e) => update("otherChallenge", e.target.value)} placeholder="Describe another challenge"/>}</div>
      </Card>
      <Card title="Journal Preferences" icon={Settings2}>
        <Field label="Default Trading Session"><select aria-label="Default Trading Session" className={selectClass} value={values.session} onChange={(e) => update("session", e.target.value)}>{["India","Asia","London","New York","Custom"].map((x) => <option key={x}>{x}</option>)}</select>{values.session === "Custom" && <input aria-label="Custom session name" className={`${textClass} mt-2`} value={values.customSession} onChange={(e) => update("customSession", e.target.value)} placeholder="Session name"/>}</Field>
        <Field label="Journal Currency"><select aria-label="Journal Currency" className={selectClass} value={values.currency} onChange={(e) => update("currency", e.target.value)}>{["INR","USD","EUR","GBP"].map((x) => <option key={x}>{x}</option>)}</select><span className="block text-[11px] text-muted-foreground">Default currency for new journal entries.</span></Field>
      </Card>
      {saveBar}
    </form>}

    {activeTab === "Notifications" && <NotificationSettings/>}
    {activeTab === "Hint Rules" && <HintLogicPanel/>}

    {activeTab === "Integrations" && isAccessReady && (isAdmin||plan==="Elite") && <Card title="Broker Connections" icon={Link2} className="overflow-hidden">
      <div className="col-span-full !grid-cols-1 !gap-0 !p-0"><p className="border-b border-border px-4 py-3 text-xs text-muted-foreground">Read-only trade import. MT5 syncs via the installed connector. Other brokers support closed-trade CSV imports; live API connections are not configured.</p>{["MetaTrader 5","Zerodha","Delta Exchange","Angel One"].map(provider => <div key={provider} className="broker-row"><span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-alt"><ShieldCheck className="size-4 text-muted-foreground"/></span><div className="min-w-0 flex-1"><p className="text-sm font-medium">{provider}</p><p className="text-xs text-muted-foreground">Fetch closed trades. No order placement.</p></div><div className="broker-actions">{provider === "MetaTrader 5" ? <button type="button" onClick={()=>{report.setSource("mt5");onNavigate?.("Journal");}} className="rounded-md border border-primary/50 bg-primary/15 px-3 py-2 text-xs font-medium text-primary">MT5 From local</button> : <label className="cursor-pointer rounded-md border border-primary/50 bg-primary/15 px-3 py-2 text-xs font-medium text-primary">Upload CSV<input type="file" accept=".csv,text/csv" aria-label={`Upload CSV for ${provider}`} className="sr-only" onChange={event=>{void loadCsv(event.target.files?.[0],provider);event.target.value="";}}/></label>}<button type="button" disabled className="rounded-md border border-border px-3 py-2 text-xs opacity-45" title={provider === "MetaTrader 5" ? "Use the installed MT5 connector" : "Live API connection not configured"}>Connect</button></div></div>)}
      <div className="px-4 pb-4 pt-3 text-xs text-muted-foreground"><a href={"data:text/csv;charset=utf-8,"+encodeURIComponent(CSV_TEMPLATE)} download="closed-trades-template.csv" className="text-info underline">Download CSV template</a><p className="mt-1">Use normalized closed-trade CSV data with dates, side, quantity and realized P&amp;L in your journal currency. Broker-specific raw order exports are not converted automatically.</p>
      {csvPreview && <div className="mt-3 rounded border border-border p-3"><p className="font-medium text-foreground">{csvPreview.broker}: {csvPreview.rows.length} closed trades ready to import</p><p className="mt-1">This adds records to the local Manual Entry journal; existing trades remain.</p><div className="mt-2 flex gap-2"><button onClick={importCsv} className="rounded bg-primary px-3 py-2 text-primary-foreground">Import trades</button><button onClick={()=>setCsvPreview(null)} className="rounded border border-border px-3 py-2">Cancel</button></div></div>}{csvMessage&&<p role="status" className="mt-2">{csvMessage}</p>}</div>
      </div>
    </Card>}
    <p className="text-[11px] text-muted-foreground">{isSupabaseConfigured ? "Profile and journal preferences sync to your account. MT5 uses the connector; other broker live connections are not configured." : "Settings are stored on this device for frontend preview. Account sync and broker connections will be available in a future step."}</p>
    {lockedIntegrations && <LockedFeature title="Broker connections are an Elite feature" description="Elite preview includes broker API connection access. Choose Elite to preview this integrations section." onClose={() => setLockedIntegrations(false)} onUpgrade={() => { setLockedIntegrations(false); onNavigate?.("Membership"); }} />}
  </div>;
}
