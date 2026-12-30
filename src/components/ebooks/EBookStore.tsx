import { AdminPostDelete, AdminSampleRestore } from "@/components/content/AdminPostControls";
import { useHiddenSamples } from "@/lib/cms";
import { PublishedContent } from "@/components/content/PublishedContent";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ShoppingBag } from "lucide-react";

type Book = { title: string; price: string; label: string; palette: [string, string]; art: string };
const books: Book[] = [
  { title: "The Trading Discipline Blueprint", price: "₹299", label: "DISCIPLINE", art: "TRADING\nDISCIPLINE\nBLUEPRINT", palette: ["#123a63", "#f59e0b"] },
  { title: "Price Action Mastery", price: "₹399", label: "STRATEGY", art: "PRICE\nACTION\nMASTERY", palette: ["#082b45", "#fbbf24"] },
  { title: "Trading Psychology", price: "₹349", label: "PSYCHOLOGY", art: "TRADING\nPSYCHOLOGY", palette: ["#352253", "#c084fc"] },
  { title: "Risk Management Playbook", price: "₹299", label: "RISK", art: "RISK\nMANAGEMENT\nPLAYBOOK", palette: ["#113345", "#22d3ee"] },
  { title: "Trading Journal Templates", price: "₹199", label: "JOURNAL", art: "TRADING\nJOURNAL\nTEMPLATES", palette: ["#3b3421", "#fbbf24"] },
  { title: "Pullback Trading Strategy", price: "₹349", label: "STRATEGY", art: "PULLBACK\nTRADING\nSTRATEGY", palette: ["#143f32", "#34d399"] },
  { title: "FVG & Liquidity Trading", price: "₹399", label: "ADVANCED", art: "FVG &\nLIQUIDITY\nTRADING", palette: ["#33204b", "#c084fc"] },
  { title: "Trader’s Mindset", price: "₹249", label: "MINDSET", art: "TRADER’S\nMINDSET", palette: ["#204044", "#22d3ee"] },
];

function Cover({ book, index }: { book: Book; index: number }) {
  const id = `cover-${index}`;
  return <div className="relative flex aspect-[4/3] items-end overflow-hidden p-3" style={{ background: `radial-gradient(ellipse at 75% 30%, ${book.palette[1]}88, transparent 46%), linear-gradient(150deg, ${book.palette[0]}, #071324 78%)` }}>
    <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(#9dc7ff20 1px, transparent 1px), linear-gradient(90deg, #9dc7ff20 1px, transparent 1px)", backgroundSize: "16px 16px" }}/>
    <svg aria-hidden="true" viewBox="0 0 120 150" className="absolute inset-x-0 bottom-0 h-3/4 w-full opacity-60" preserveAspectRatio="none"><defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={book.palette[1]} stopOpacity=".65"/><stop offset="1" stopColor={book.palette[1]} stopOpacity="0"/></linearGradient></defs><polygon points="0,138 16,117 33,124 53,91 69,102 90,50 120,21 120,150 0,150" fill={`url(#${id})`}/><polyline points="0,138 16,117 33,124 53,91 69,102 90,50 120,21" fill="none" stroke={book.palette[1]} strokeWidth="2"/></svg>
    <span className="absolute left-2 top-2 rounded border border-white/20 bg-black/20 px-1.5 py-0.5 text-[8px] font-bold tracking-[.16em] text-white/80">{book.label}</span><BookOpen className="absolute right-2 top-2 size-4" style={{ color: book.palette[1] }}/>
    <div className="relative w-full border-l-2 pl-2.5" style={{ borderColor: book.palette[1] }}><p className="whitespace-pre-line text-sm font-black uppercase leading-[1.08] tracking-tight text-white drop-shadow-lg sm:text-base">{book.art}</p><p className="mt-2 text-[7px] font-semibold tracking-[.2em] text-white/70">DISCIPLINE TRADER</p></div>
    <span className="absolute bottom-2 right-2 size-2 rounded-full" style={{ background: book.palette[1] }}/>
  </div>;
}

export function EBookStore() {
  const {hidden}=useHiddenSamples("E-Book Store");
  const [selected,setSelected]=useState<Book|null>(null);
  const [step,setStep]=useState<"grid"|"delivery"|"confirmation">("grid");
  const [email,setEmail]=useState("");
  const submit=(event:FormEvent)=>{event.preventDefault();setStep("confirmation");};
  if(step==="delivery"&&selected)return <div className="mx-auto w-full max-w-xl space-y-4"><button onClick={()=>setStep("grid")} className="inline-flex items-center gap-2 rounded-md bg-primary px-2.5 py-1.5 text-sm font-bold text-primary-foreground hover:brightness-110"><ArrowLeft className="size-4"/>Back to books</button><form onSubmit={submit} className="rounded-lg border border-border bg-card"><header className="border-b border-border px-4 py-3"><h2 className="text-base font-semibold">E-book Order Preview</h2><p className="mt-1 text-xs text-muted-foreground">Digital delivery only. No payment or download is processed here.</p></header><div className="grid gap-3 p-4 sm:grid-cols-[112px_1fr]"><div className="mx-auto w-24 overflow-hidden rounded-md sm:w-28"><Cover book={selected} index={books.indexOf(selected)}/></div><div className="space-y-3"><div><h3 className="font-semibold">{selected.title}</h3><p className="mt-1 text-sm text-muted-foreground">{selected.price} · Sample catalog item</p></div><label className="block space-y-1.5 text-xs font-medium">Delivery Email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm" placeholder="reader@example.com"/></label></div></div><div className="flex justify-end border-t border-border p-4"><button className="inline-flex items-center gap-2 rounded-md bg-primary px-3.5 py-2.5 text-sm font-semibold text-primary-foreground">Review Order<ArrowRight className="size-4"/></button></div></form></div>;
  if(step==="confirmation"&&selected)return <section className="mx-auto max-w-xl space-y-4 rounded-lg border border-profit/30 bg-card p-5 sm:p-6"><div className="flex items-center gap-3"><CheckCircle2 className="size-9 text-profit"/><div><h2 className="text-lg font-semibold">E-book Order Confirmation · Preview</h2><p className="text-xs text-muted-foreground">This order is a preview only. No payment or download access was created.</p></div></div><div className="rounded-md border border-border bg-background p-4"><p className="text-sm font-semibold">{selected.title}</p><p className="mt-1 text-xs text-muted-foreground">Delivery to: {email}</p><div className="mt-3 flex justify-between border-t border-border pt-3 text-sm"><span>Sample order · DS-BOOK-PREVIEW</span><b>{selected.price}</b></div></div><button onClick={()=>{setStep("grid");setSelected(null);}} className="rounded-md bg-primary px-3 py-2 text-sm font-bold text-primary-foreground hover:brightness-110">Back to Store</button></section>;
  return <div className="mx-auto w-full max-w-7xl space-y-6"><AdminSampleRestore page="E-Book Store" count={hidden.size}/><PublishedContent page="E-Book Store"/><div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4 lg:gap-6">{books.filter(book=>!hidden.has(book.title)).map((book, index) => <article key={book.title} className="relative min-w-0 overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-info/50"><Cover book={book} index={index}/><div className="flex min-h-[68px] items-start justify-between gap-2 p-2.5 sm:p-3"><h2 className="line-clamp-2 text-xs font-semibold leading-snug sm:text-sm">{book.title}</h2><span className="shrink-0 text-xs font-bold tabular-nums text-foreground sm:text-sm">{book.price}</span></div><div className="px-2.5 pb-2.5 sm:px-3"><button onClick={()=>{setSelected(book);setStep("delivery");}} className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border px-2.5 py-2 text-xs font-medium hover:bg-surface-alt"><ShoppingBag className="size-3.5"/>Order Preview</button><AdminPostDelete page="E-Book Store" title={book.title} sampleKey={book.title}/></div></article>)}</div><PublishedContent page="E-Book Store" position="end"/></div>;
}
