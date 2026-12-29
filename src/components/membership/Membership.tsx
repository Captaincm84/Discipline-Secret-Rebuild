import {useDemo} from "@/lib/demo";
import { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, ChartNoAxesCombined, Check, CheckCircle2, ClipboardList, Crown, Download, FileText, Gem, LineChart, LoaderCircle, Newspaper, ShieldCheck, Sparkles, Target, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAccess } from "@/components/access/AccessContext";
import { supabaseRest } from "@/lib/supabase";

type Feature = { label: string; included: boolean };
type Plan = { name: string; price: string; description: string; features: Feature[]; cta: string; featured?: boolean; icon: LucideIcon };
const commonFree: Feature[] = [
  { label: "News", included: true }, { label: "Blogs", included: true }, { label: "Daily Tracker · 5-day free trial", included: true }, { label: "E-Book Store", included: true }, { label: "Manual Journal", included: true },
  { label: "Performance Summary", included: true }, { label: "Visual Analytics", included: false }, { label: "Trades Breakdown", included: false },
  { label: "TradingView Charts · 1", included: true }, { label: "Broker API Connection", included: false }, { label: "Automatic Journal Filled", included: false },
  { label: "Data Export", included: false }, { label: "Free Indicators", included: false }, { label: "Tutorials & Audiobooks", included: false }, { label: "AI Analysis", included: false },
];
const plans: Plan[] = [
  { name: "Free", price: "\u20B90", description: "Get started with core features", features: commonFree, cta: "Current Plan", icon: Sparkles },
  { name: "Pro", price: "\u20B9299", description: "Advanced tools and deeper insights", featured: true, features: [
    { label: "News", included: true }, { label: "Blogs", included: true }, { label: "Daily Tracker", included: true }, { label: "E-Book Store", included: true }, { label: "Manual Journal", included: true }, { label: "Performance Summary", included: true },
    { label: "Visual Analytics", included: true }, { label: "Trades Breakdown", included: true }, { label: "TradingView Charts · 2", included: true },
    { label: "Broker API Connection", included: false }, { label: "Automatic Journal Filled", included: false }, { label: "Data Export", included: false },
    { label: "Free Indicators", included: false }, { label: "Tutorials & Audiobooks", included: false }, { label: "AI Analysis", included: false },
  ], cta: "Upgrade to Pro", icon: Crown },
  { name: "Elite", price: "\u20B9599", description: "Complete trading and learning access", features: [
    { label: "News", included: true }, { label: "Blogs", included: true }, { label: "Daily Tracker", included: true }, { label: "E-Book Store", included: true }, { label: "Manual Journal", included: true }, { label: "Performance Summary", included: true },
    { label: "Visual Analytics", included: true }, { label: "Trades Breakdown", included: true }, { label: "TradingView Charts · 6", included: true },
    { label: "Broker API Connection", included: true }, { label: "Automatic Journal Filled", included: true }, { label: "Data Export", included: true },
    { label: "Free Indicators", included: true }, { label: "Tutorials & Audiobooks", included: true }, { label: "AI Analysis", included: true },
  ], cta: "Upgrade to Elite", icon: Gem },
];
const perks: { label: string; icon: LucideIcon }[] = [
  { label: "Daily Tracker", icon: ClipboardList }, { label: "Journal & Performance", icon: LineChart }, { label: "TradingView · 1 / 2 / 6 charts", icon: ChartNoAxesCombined },
  { label: "Analytics & Breakdown", icon: Target }, { label: "News & Market Updates", icon: Newspaper }, { label: "Tutorials & Learning", icon: BookOpen }, { label: "Export & Audio Books", icon: Download },
];

function PlanCard({ plan, onSelect }: { plan: Plan; onSelect: (name: string) => void }) {
  const Icon = plan.icon;
  return <article className={cn("relative flex min-w-0 flex-col rounded-xl border bg-card p-4 sm:p-5", plan.featured ? "border-info shadow-[0_0_0_1px_var(--info),0_0_22px_color-mix(in_oklch,var(--info)_16%,transparent)]" : "border-border")}>
    {plan.featured && <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-info/50 bg-info px-3 py-1 text-[10px] font-bold text-background">MOST POPULAR</span>}
    <div className="flex items-center gap-2"><span className={cn("flex size-9 items-center justify-center rounded-lg", plan.name === "Free" ? "bg-profit/10 text-profit" : plan.name === "Pro" ? "bg-warning/10 text-warning" : "bg-warning/10 text-warning")}><Icon className="size-5"/></span><div className="min-w-0"><h3 className="text-base font-bold">{plan.name} Plan</h3><p className="truncate text-[11px] text-muted-foreground">{plan.description}</p></div></div>
    <p className="mt-4 border-b border-border pb-3"><span className="text-3xl font-bold tabular-nums">{plan.price}</span><span className="ml-1 text-xs text-muted-foreground">/ month</span></p>
    <ul className="my-3 flex-1 space-y-1.5">{plan.features.map((feature) => <li key={feature.label} className={cn("flex items-center gap-2 text-[12px] leading-snug", feature.included ? "text-foreground" : "text-muted-foreground/70")}><span className={cn("flex size-4 shrink-0 items-center justify-center", feature.included ? "text-profit" : "text-muted-foreground")} aria-hidden="true">{feature.included ? <Check className="size-4" strokeWidth={2.5}/> : <X className="size-3.5"/>}</span><span>{feature.label}</span></li>)}</ul>
    <button onClick={() => onSelect(plan.name)} className={cn("mt-auto flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors", plan.featured ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90" : plan.name === "Elite" ? "border-warning text-warning hover:bg-warning/10" : "border-border text-foreground hover:bg-surface-alt")}>{plan.cta}{plan.name !== "Free" && <ArrowRight className="size-4"/>}</button>
  </article>;
}

export function Membership() {
  const {demo}=useDemo();
  const { plan: currentPlan } = useAccess();
  const [step, setStep] = useState<"plans" | "checkout" | "success">("plans");
  const [selectedPlan, setSelectedPlan] = useState<Plan>(plans[1]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [activation, setActivation] = useState<{ plan: "Pro" | "Elite"; endsAt: string | null; demo: boolean } | null>(null);
  const activate = async () => {
    if(demo)return;
    if (busy) return;
    setBusy(true); setNotice("");
    try {
      const result = await supabaseRest<{ plan: "Pro" | "Elite"; endsAt: string | null; demo: boolean }>("rpc/activate_demo_membership", { method: "POST", body: JSON.stringify({ p_plan: selectedPlan.name }) });
      setActivation(result);
      setSelectedPlan(plans.find(p => p.name === result.plan) || selectedPlan);
      window.dispatchEvent(new Event("discipline-auth-changed"));
      setStep("success");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Unable to activate membership. Try again.");
    } finally { setBusy(false); }
  };
  return <div className="space-y-4">
    <div><p className="text-xs text-muted-foreground">Current plan</p><p className="text-sm font-semibold">{currentPlan}</p></div>
    {step === "plans" && <><div className="grid min-w-0 items-stretch gap-3 lg:grid-cols-3">{plans.map(item => <PlanCard key={item.name} plan={{ ...item, cta: item.name === currentPlan ? "Current Plan" : item.name === "Free" || currentPlan === "Elite" ? "Included" : item.cta }} onSelect={name => { if (name === "Free" || name === currentPlan || currentPlan === "Elite") return; setSelectedPlan(plans.find(p => p.name === name)!); setNotice(""); setStep("checkout"); }}/>)}</div><p className="text-xs text-muted-foreground">Demo membership: Pro or Elite access for 30 days. No payment is collected. One demo period per account; upgrading during the demo keeps its original expiry.</p></>}
    {step === "checkout" && <div className="space-y-4"><button disabled={busy} onClick={()=>{setStep("plans");setNotice("");}} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"><ArrowLeft className="size-4"/>Back to plans</button><section className="mx-auto max-w-2xl rounded-lg border border-border bg-card p-5"><h3 className="text-lg font-semibold">Checkout · {selectedPlan.name}</h3><p className="mt-2 text-sm text-muted-foreground">Activate your 30-day demo membership. No card, UPI or payment is required. Daily Tracker remains limited to its separate 5-day free trial for non-paid accounts.</p><div className="my-4 flex justify-between border-y border-border py-3 text-sm"><span>Amount due today</span><b>{"\u20B90"}</b></div><ul className="grid gap-2 sm:grid-cols-2">{selectedPlan.features.filter(f=>f.included).map(f=><li key={f.label} className="flex items-center gap-2 text-xs"><CheckCircle2 className="size-4 text-profit shrink-0"/>{f.label}</li>)}</ul><button disabled={busy||demo} onClick={()=>void activate()} className="mt-5 flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy&&<LoaderCircle className="size-4 animate-spin"/>}{busy?"Activating…":"Confirm demo membership"}</button>{notice&&<p role="alert" className="mt-3 text-sm text-loss">{notice}</p>}</section></div>}
    {step === "success" && activation && <section className="mx-auto max-w-2xl space-y-4 rounded-lg border border-profit/30 bg-card p-5 sm:p-6"><div className="flex items-center gap-3"><CheckCircle2 className="size-10 text-profit"/><div><h3 className="text-lg font-semibold">Membership Successful</h3><p className="text-sm text-muted-foreground">Thank you! Your {activation.plan} membership is now active.</p></div></div><p className="text-xs text-muted-foreground">{activation.demo ? "Demo membership · No payment collected." : "Existing membership."} {activation.endsAt && `Access expires on ${new Date(activation.endsAt).toLocaleDateString()}.`}</p><h4 className="text-sm font-semibold">You can now access:</h4><ul className="grid gap-2 sm:grid-cols-2">{selectedPlan.features.filter(f=>f.included).map(f=><li key={f.label} className="flex items-center gap-2 text-xs"><CheckCircle2 className="size-4 shrink-0 text-profit"/>{f.label}</li>)}</ul><button onClick={()=>setStep("plans")} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Return to Membership</button></section>}
  </div>;
}
