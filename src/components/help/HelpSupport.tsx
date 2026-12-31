import { useTabSwipe } from "@/lib/tab-swipe";
import { useState } from "react";
import { ArrowRight, BookOpenCheck, Brain, FileText, Headphones, Mail, MessageCircleQuestion, ShieldCheck, ShieldAlert, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

type HelpTab = "Contact" | "FAQ" | "Terms";
const tabs: { name: HelpTab; icon: typeof Headphones }[] = [{ name: "Contact", icon: Headphones }, { name: "FAQ", icon: MessageCircleQuestion }, { name: "Terms", icon: FileText }];
const faqs = [
  { question: "What is Discipline Secrets?", answer: "Discipline Secrets is an educational space for traders to understand trading psychology, practise discipline, manage emotional reactions and develop and review their own strategies." },
  { question: "How can the Trading Journal help?", answer: "The Trading Journal lets you record trades, setups and reflections. Reviewing those notes can help you notice habits and compare your actions with your own rules." },
  { question: "What can I learn from Analytics?", answer: "Analytics organizes your recorded activity into summaries and breakdowns, helping you review patterns in your own trade history. It does not predict future results." },
  { question: "How do Tutorials support my learning?", answer: "Tutorials provide sample learning material on trading psychology, discipline, emotional control and strategy development for you to study at your own pace." },
  { question: "Does Discipline Secrets provide trading signals or calls?", answer: "No. The platform does not provide trading signals, buy/sell calls, personal investment recommendations or financial advice. You make your own trading decisions." },
  { question: "Which plan includes paid features?", answer: "The Membership page lists the features and prices for Free, Pro and Elite. Free supports 1 TradingView chart, Pro supports 2, and Elite supports 6 and includes Export Data and Audio Books. Visit Membership for the complete current plan comparison." },
  { question: "Can I get a refund for a membership or digital product?", answer: "Paid memberships and digital products follow the No Refund policy, except where a refund is required under applicable law. See the Terms tab for the full statement." },
];

function ContactPanel() {
  return <section className="mx-auto max-w-2xl rounded-lg border border-border bg-card p-4 sm:p-5"><div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info"><Mail className="size-5"/></span><div><h3 className="text-base font-semibold">Contact Support</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Need help with Discipline Secrets? Our support contact details will be added here.</p></div></div><div className="mt-4 flex items-center gap-3 rounded-md border border-border bg-background p-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-alt text-info"><Mail className="size-4"/></span><div><p className="text-xs font-medium">Support email</p><p className="text-sm text-muted-foreground">Support email coming soon</p></div></div><p className="mt-3 text-[11px] text-muted-foreground">There is no support form or external contact link in this preview.</p></section>;
}

function FAQPanel({ onMembership }: { onMembership: () => void }) {
  return <div className="space-y-3"><div className="rounded-lg border border-info/25 bg-info/5 p-3"><div className="flex items-start gap-2.5"><Brain className="mt-0.5 size-4 shrink-0 text-info"/><p className="text-xs leading-relaxed text-muted-foreground">Discipline Secrets focuses on education, journaling and reviewing your own decisions. It does not tell you which trades to place.</p></div></div><div className="space-y-2">{faqs.map((faq) => <details key={faq.question} className="group rounded-lg border border-border bg-card"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-medium marker:hidden [&::-webkit-details-marker]:hidden"><span>{faq.question}</span><span className="text-muted-foreground transition-transform group-open:rotate-180">⌄</span></summary><p className="border-t border-border px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">{faq.answer}{faq.question === "Which plan includes paid features?" && <button onClick={onMembership} className="ml-1 inline-flex items-center gap-1 font-semibold text-info hover:underline">View Membership <ArrowRight className="size-3"/></button>}</p></details>)}</div><button onClick={onMembership} className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-info hover:bg-surface-alt"><Sparkles className="size-3.5"/>See Membership plans<ArrowRight className="size-3.5"/></button></div>;
}

function TermsPanel() {
  return <div className="mx-auto max-w-3xl space-y-3">
    <section className="rounded-lg border border-border bg-card p-4"><div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info"><BookOpenCheck className="size-5"/></span><div><h3 className="text-sm font-semibold">Purpose of the Platform</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Discipline Secrets is for education, journaling and analysing your own trades. It is not a broker, execution service or financial adviser.</p></div></div></section>
    <section className="rounded-lg border border-loss/25 bg-loss/5 p-4"><div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-loss/10 text-loss"><ShieldAlert className="size-5"/></span><div><h3 className="text-sm font-semibold">No Signals or Financial Advice</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">We do not provide trading signals, buy/sell calls, personal investment recommendations or financial advice. All trading decisions are your own responsibility. Trading involves risk, and the platform makes no promise of results.</p></div></div></section>
    <section className="rounded-lg border border-border bg-card p-4"><div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info"><ShieldCheck className="size-5"/></span><div><h3 className="text-sm font-semibold">No False Promises</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">We do not make fake promises or guarantee trading profits. We aim to help you get back on track through honest journaling, reflection and consistent habits.</p></div></div></section>
    <section className="rounded-lg border border-warning/25 bg-warning/5 p-4"><div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning"><FileText className="size-5"/></span><div><h3 className="text-sm font-semibold">No Refund — Paid Memberships & Digital Products</h3><p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Paid memberships and digital products are non-refundable once purchased or accessed. Exceptions apply where a refund or other remedy is required by applicable law.</p></div></div></section>
    <p className="text-[11px] leading-relaxed text-muted-foreground">These terms are shown for frontend preview. Applicable consumer protections and mandatory rights remain unaffected.</p>
  </div>;
}

export function HelpSupport({ onMembership }: { onMembership: () => void }) {
  const [active, setActive] = useState<HelpTab>("Contact");
  const swipe=useTabSwipe(tabs.map(t=>t.name),active,setActive);
  return <div {...swipe} className="tab-swipe-page space-y-4">
    <div role="tablist" aria-label="Help and Support sections" className="mobile-tab-group swipe-tabs rounded-lg border border-border bg-card p-1 lg:mx-auto lg:max-w-3xl">{tabs.map(({ name, icon: Icon }) => <button key={name} role="tab" aria-selected={active === name} onClick={() => setActive(name)} className={cn("flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-semibold transition-colors sm:gap-2 sm:text-sm", active === name ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-surface-alt hover:text-foreground")}><Icon className="size-4"/>{name === "Terms" ? "Terms" : name}</button>)}</div>
    <div role="tabpanel">{active === "Contact" ? <ContactPanel/> : active === "FAQ" ? <FAQPanel onMembership={onMembership}/> : <TermsPanel/>}</div>
  </div>;
}
