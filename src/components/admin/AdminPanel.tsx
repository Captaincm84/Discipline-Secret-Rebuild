import {HintLogicPanel} from "@/components/settings/HintLogicPanel";
import { usePageTab } from "@/lib/page-navigation";
import { ContentManager } from "./ContentManager";
import { useTabSwipe } from "@/lib/tab-swipe";
import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, Check, LoaderCircle, Newspaper, ShieldCheck, Users, X } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAccess } from "@/components/access/AccessContext";
import { supabaseRest } from "@/lib/supabase";

type AdminSummary = {
  activeMembers: number; newSignups: number; failedPayments: number; pendingPayments: number;
  tiers: { plan: string; members: number }[]; growth: { month: string; newMemberships: number; revenue: number; planValue?: number }[];
  expiringSoon: number; pastDue: number; pendingMemberships: number;
  transactions: { id: string; amount: number; currency: string; status: string; created_at: string }[];
  activity: { created_at: string; event: string }[];
};

function AdminOverview({ onMemberships }: { onMemberships: () => void }) {
  const [data, setData] = useState<AdminSummary | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    supabaseRest<AdminSummary>("rpc/admin_dashboard_summary", { method: "POST", body: "{}", signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(() => { if (!controller.signal.aborted) { setData(null); setError("Unable to load admin metrics. Confirm admin access and try again."); } });
    return () => controller.abort();
  }, [version]);
  if (error) return <div role="alert" className="rounded-lg border border-loss/30 bg-card p-4 text-sm text-loss">{error} <button onClick={() => setVersion(v => v + 1)} className="underline">Retry</button></div>;
  if (!data) return <div role="status" className="flex items-center gap-2 p-5 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Loading dashboard…</div>;
  const cards = [
    ["Active Members", String(data.activeMembers), "Current active membership"],
    ["MRR", "—", "Recurring billing not connected"],
    ["New Signups", String(data.newSignups), "Last 30 days"],
    ["Churn Rate", "—", "Cancellation history unavailable"],
    ["Failed / Pending Payments", `${data.failedPayments} / ${data.pendingPayments}`, "All recorded payments"]
  ];
  const matches = (value: unknown) => JSON.stringify(value).toLowerCase().includes(search.trim().toLowerCase());
  const formatDate = (value: string) => new Date(value).toLocaleString();
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{cards.map(([label, value, sub]) => <section key={label} className="rounded-lg border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{sub}</p></section>)}</div>
    <div className="grid gap-3 lg:grid-cols-2">
      <section className="min-w-0 rounded-lg border border-border bg-card p-4"><h3 className="text-sm font-semibold">Revenue &amp; Membership Value (INR)</h3><p className="text-xs text-muted-foreground">Collected payments and nominal value of new paid-tier memberships (including free demos)</p><div className="mt-3 h-48"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.growth}><CartesianGrid strokeDasharray="3 3" stroke="#334155"/><XAxis dataKey="month" tick={{fontSize:10}}/><YAxis tick={{fontSize:10}}/><Tooltip/><Legend/><Area name="Plan value" dataKey="planValue" stroke="#a78bfa" fill="#a78bfa" fillOpacity={0.15}/><Area name="Collected revenue" dataKey="revenue" stroke="#38bdf8" fill="#0ea5e9" fillOpacity={0.15}/></AreaChart></ResponsiveContainer></div></section>
      <section className="min-w-0 rounded-lg border border-border bg-card p-4"><h3 className="text-sm font-semibold">Membership Growth</h3><p className="text-xs text-muted-foreground">Memberships started by month</p><div className="mt-3 h-48"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.growth}><CartesianGrid strokeDasharray="3 3" stroke="#334155"/><XAxis dataKey="month" tick={{fontSize:10}}/><YAxis allowDecimals={false} tick={{fontSize:10}}/><Tooltip/><Bar dataKey="newMemberships" fill="#3b82f6" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></section>
      <section className="rounded-lg border border-border bg-card p-4"><h3 className="text-sm font-semibold">Members by Plan</h3>{["Free","Pro","Elite"].map(plan => { const count = data.tiers.find(t => t.plan === plan)?.members || 0; return <div className="mt-3" key={plan}><div className="flex justify-between text-xs"><span>{plan}</span><b>{count}</b></div><div className="mt-1 h-2 rounded bg-background"><div className="h-full rounded bg-primary" style={{width: `${data.activeMembers ? count/data.activeMembers*100 : 0}%`}}/></div></div>; })}<p className="mt-4 text-xs text-muted-foreground">Trial-to-paid conversion: unavailable (trial tracking not connected)</p></section>
      <section className="rounded-lg border border-border bg-card p-4"><h3 className="text-sm font-semibold">Actionable Alerts</h3><div className="mt-2 divide-y divide-border">{[["Expiring in 7 days",data.expiringSoon],["Past due",data.pastDue],["Pending memberships",data.pendingMemberships]].map(([label,count]) => <div className="flex justify-between py-2 text-xs" key={label}><span>{label}</span><b className={Number(count)>0?"text-warning":""}>{count}</b></div>)}</div><p className="mt-2 text-xs text-muted-foreground">Support tickets / approval workflow not connected.</p><button onClick={onMemberships} className="mt-3 rounded-md border border-border px-3 py-2 text-xs hover:bg-surface-alt">Membership settings</button></section>
    </div>
    <section className="rounded-lg border border-border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold">Recent Transactions</h3><div className="flex gap-2"><input aria-label="Search transactions and activity" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search recent records" className="min-w-0 rounded-md border border-input bg-background px-3 py-2 text-xs"/><button onClick={() => setVersion(v=>v+1)} className="rounded-md border border-border px-3 py-2 text-xs">Reload</button></div></div><div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs"><thead className="text-muted-foreground"><tr><th className="p-2">Date</th><th className="p-2">Reference</th><th className="p-2">Amount</th><th className="p-2">Status</th></tr></thead><tbody>{data.transactions.filter(matches).map(row => <tr key={row.id} className="border-t border-border"><td className="p-2 whitespace-nowrap">{formatDate(row.created_at)}</td><td className="p-2">{row.id.slice(0,8)}</td><td className="p-2 tabular-nums">{row.currency} {Number(row.amount).toFixed(2)}</td><td className="p-2 capitalize">{row.status}</td></tr>)}</tbody></table>{!data.transactions.filter(matches).length && <p className="p-3 text-xs text-muted-foreground">No matching transactions.</p>}</div></section>
    <section className="rounded-lg border border-border bg-card p-4"><h3 className="text-sm font-semibold">Recent Activity</h3><p className="mt-1 text-xs text-muted-foreground">Recorded signups and membership creation; not a full audit log.</p><div className="mt-2 divide-y divide-border">{data.activity.filter(matches).map((row,i) => <div key={i} className="flex flex-wrap justify-between gap-2 py-2 text-xs"><span>{row.event}</span><span className="text-muted-foreground">{formatDate(row.created_at)}</span></div>)}</div>{!data.activity.filter(matches).length && <p className="text-xs text-muted-foreground">No matching activity.</p>}</section>
  </div>;
}

type Section = "Overview" | "Memberships" | "Content" | "News" | "Hint Rules";
export function AdminPanel() {
  const { isAdmin } = useAccess();
  const [section, setSection] = usePageTab<Section>("Admin Dashboard",["Overview","Memberships","Content","News","Hint Rules"],"Overview");
  const [saved, setSaved] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [plan, setPlan] = useState(() => { try { return JSON.parse(localStorage.getItem("discipline.admin.plan-preview.v1") || "{}").plan || "Pro"; } catch { return "Pro"; } });
  const [price, setPrice] = useState(() => { try { return JSON.parse(localStorage.getItem("discipline.admin.plan-preview.v1") || "{}").price ?? "299"; } catch { return "299"; } });
  const [available, setAvailable] = useState(() => { try { return JSON.parse(localStorage.getItem("discipline.admin.plan-preview.v1") || "{}").available ?? true; } catch { return true; } });
  const [headline, setHeadline] = useState("");
  const tabs: Section[] = ["Overview", "Memberships", "Content", "News", "Hint Rules"];
  const save = (event: FormEvent) => { event.preventDefault(); setConfirm(true); };
  const confirmSave = () => { if(section==="Memberships"){try{localStorage.setItem("discipline.admin.plan-preview.v1",JSON.stringify({plan,price,available}));setError(false);}catch{setError(true);setConfirm(false);return;}} setConfirm(false); setLoading(true); window.setTimeout(() => { setLoading(false); setSaved("Changes saved in this preview."); }, 700); };
  const chooseSection=(tab:Section)=>{setSection(tab);setSaved("");};
  const swipe=useTabSwipe(tabs,section,chooseSection);
  if (!isAdmin) return null;
  return <div {...swipe} className="tab-swipe-page mx-auto w-full max-w-5xl space-y-4">
    <div className="flex items-start gap-2.5"><span className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-info/10 text-info"><ShieldCheck className="size-5"/></span><div><h2 className="text-lg font-semibold">Admin Dashboard</h2><p className="text-xs text-muted-foreground">Manage memberships and publish learning content.</p></div></div>
    <div role="tablist" aria-label="Admin sections" className="segmented-control admin-tabs flex gap-1 overflow-x-auto border-b border-border pb-2">{tabs.map((tab)=><button key={tab} role="tab" aria-selected={section===tab} onClick={()=>chooseSection(tab)} className={`shrink-0 rounded-md px-3 py-2 text-sm ${section===tab?"bg-primary text-primary-foreground":"text-muted-foreground hover:bg-surface-alt"}`}>{tab}</button>)}</div>
    {section === "Overview" && <AdminOverview onMemberships={() => setSection("Memberships")} />}
    {section === "Memberships" && <form onSubmit={save} className="rounded-lg border border-border bg-card"><header className="border-b border-border px-4 py-3"><h3 className="text-sm font-semibold">Plan Catalog Form</h3><p className="mt-1 text-xs text-muted-foreground">Preview editing only. Changes do not update customer accounts.</p></header><div className="grid gap-3 p-4 sm:grid-cols-2"><label className="space-y-1.5 text-xs font-medium">Plan<select value={plan} onChange={e=>{setPlan(e.target.value);setError(false);setSaved("");}} className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm"><option>Pro</option><option>Free</option><option>Elite</option></select></label><label className="space-y-1.5 text-xs font-medium">Monthly Price (INR)<input type="number" min="0" required value={price} onChange={e=>{setPrice(e.target.value);setError(false);setSaved("");}} className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm"/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={available} onChange={e=>{setAvailable(e.target.checked);setSaved("");}} className="accent-primary"/>Plan available for selection</label></div><div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3"><span className="text-xs text-muted-foreground">Preview only</span><button className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Save Preview</button></div></form>}
    {section === "Hint Rules" && <HintLogicPanel/>}
    {section === "Content" && <ContentManager/>}
    {section === "News" && <form onSubmit={save} className="rounded-lg border border-border bg-card"><header className="border-b border-border px-4 py-3"><h3 className="text-sm font-semibold">News Form</h3><p className="mt-1 text-xs text-muted-foreground">Compose a sample item. This does not publish or distribute news.</p></header><div className="grid gap-3 p-4 sm:grid-cols-2"><label className="space-y-1.5 text-xs font-medium sm:col-span-2">Headline<input required value={headline} onChange={e=>setHeadline(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm" placeholder="Market update headline"/></label><label className="space-y-1.5 text-xs font-medium">Category<select className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm">{["Market","Economy","Company","Education"].map(x=><option key={x}>{x}</option>)}</select></label><label className="space-y-1.5 text-xs font-medium">Priority<select className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm"><option>Normal</option><option>Important</option><option>Breaking</option></select></label></div><div className="flex justify-end border-t border-border p-4"><button className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Save News Preview</button></div></form>}
    {loading && <div role="status" className="flex items-center gap-2 rounded-md border border-info/30 bg-info/10 px-3 py-2 text-sm text-info"><LoaderCircle className="size-4 animate-spin"/>Saving preview…</div>}{saved && <p role="status" className="flex items-center gap-2 text-sm text-profit"><Check className="size-4"/>{saved}</p>}
    {error && <div role="alert" className="flex items-center justify-between rounded-md border border-loss/30 bg-loss/10 px-3 py-2 text-sm text-loss">Preview error: sample changes could not be applied. <button aria-label="Dismiss error" onClick={()=>setError(false)}><X className="size-4"/></button></div>}
    {confirm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"><section role="dialog" aria-modal="true" className="w-full max-w-sm rounded-lg border border-border bg-card p-5"><h3 className="font-semibold">Save preview changes?</h3><p className="mt-2 text-sm text-muted-foreground">This only updates the current frontend preview.</p><div className="mt-5 flex justify-end gap-2"><button onClick={()=>setConfirm(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button><button onClick={confirmSave} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Confirm Save</button></div></section></div>}
  </div>;
}
