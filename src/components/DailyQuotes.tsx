import {useEffect,useRef,useState} from "react";
import {Lightbulb,X} from "lucide-react";
import {supabaseAuth} from "@/lib/supabase";
import {quoteSchedule} from "@/lib/quote-schedule";
type Quote={slot:string;topic:string;text:string;author:string;source:string};
export function DailyQuotes(){
 const [now,setNow]=useState(()=>new Date()),[open,setOpen]=useState(false);
 const {date,slot,key}=quoteSchedule(now);
 const [quotes,setQuotes]=useState<Quote[]>([]),[error,setError]=useState(false),[read,setRead]=useState("");
 const root=useRef<HTMLDivElement>(null);
 const readKey="discipline.quote-read:"+(supabaseAuth.readSession()?.user.id||"guest")+":"+key;
 const quote=quotes.find(q=>q.slot===slot);
 useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),15000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{setOpen(false);try{setRead(localStorage.getItem(readKey)==="1"?readKey:"");}catch{setRead("");}},[readKey]);
 useEffect(()=>{
  const controller=new AbortController();setError(false);setQuotes([]);
  try{const saved=JSON.parse(localStorage.getItem("discipline.quotes:"+date)||"null");if(Array.isArray(saved)&&saved.length===2&&saved.every(q=>q&&typeof q.text==="string")){setQuotes(saved);return()=>controller.abort();}}catch{}
  void fetch("/api/daily-quotes?date="+date,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{if(!Array.isArray(d.quotes)||d.quotes.length!==2)throw Error();if(controller.signal.aborted)return;setQuotes(d.quotes);try{localStorage.setItem("discipline.quotes:"+date,JSON.stringify(d.quotes));}catch{}}).catch(()=>{if(!controller.signal.aborted)setError(true);});
  return()=>controller.abort();
 },[date]);
 useEffect(()=>{if(open&&quote){setRead(readKey);try{localStorage.setItem(readKey,"1");}catch{}}},[open,quote,readKey]);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(false);};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};},[open]);
 return <div ref={root} className="relative shrink-0">
  <button type="button" aria-label="Daily inspiration" aria-expanded={open} aria-controls="daily-quote-popup" title={slot?"Read your daily quote":"Your next quote arrives at 9 AM"} onClick={()=>setOpen(v=>!v)} className={"grid size-9 place-items-center rounded-full hover:bg-surface-alt "+(slot&&read!==readKey?"animate-pulse text-warning motion-reduce:animate-none":"text-muted-foreground")}><Lightbulb className="size-5"/>{slot&&read!==readKey&&<span className="sr-only">Unread quote</span>}</button>
  {open&&<section id="daily-quote-popup" aria-label="Daily quote" className="fixed right-4 top-14 z-50 mt-2 sm:absolute sm:right-0 sm:top-full w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-4 text-left shadow-xl">
   <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">A moment for yourself</h2><button aria-label="Close daily quote" onClick={()=>setOpen(false)} className="rounded p-1 hover:bg-surface-alt"><X className="size-4"/></button></div>
   {!slot?<p className="mt-3 text-sm text-muted-foreground">Your morning quote arrives at 9 AM. A second quote arrives at 9 PM.</p>:!quote?<p role="status" className="mt-3 text-sm text-muted-foreground">{error?"Daily quotes are temporarily unavailable.":"Loading your quote…"}</p>:<><p className="mt-3 text-xs text-info">{slot==="morning"?"Morning · 9 AM":"Before sleep · 9 PM"} · {quote.topic}</p><blockquote className="mt-2 text-sm leading-6">{quote.text}</blockquote><p className="mt-2 text-xs text-muted-foreground">— {quote.author}</p>{quote.source==="ZenQuotes"&&<a className="mt-3 inline-block text-[10px] text-muted-foreground underline" href="https://zenquotes.io/" target="_blank" rel="noreferrer">Quotes provided by ZenQuotes</a>}</>}
  </section>}
 </div>;
}
