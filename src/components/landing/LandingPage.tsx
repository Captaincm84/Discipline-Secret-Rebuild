import { BrandLogo } from "@/components/BrandLogo";
import { useRef, useState } from "react";
import { ProductPreview } from "./ProductPreview";
import { MarketTicker } from "./MarketTicker";
import { useHorizontalSwipe } from "@/lib/tab-swipe";
import { Activity, ArrowRight, BarChart3, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Crosshair, ShieldCheck } from "lucide-react";

const features=[
 "Manual Trade Journal", "Automatic MT5 Journal",
 "Performance Analytics", "AI Journal Analysis",
 "Multi-Chart Workspace", "News & Economic Calendar",
 "Daily Habits & Discipline", "Water Intake Tracking",
 "Task Management", "Task Reminders",
 "Trade Update Alerts", "Strategy Review & Improvement",
 "Paper Trading", "Historical Chart Replay",
 "Strategy Backtesting", "E-Books & Tutorials",
];
const slides=[
 {position:"100% 0%",title:"Plan before you act",body:"A written plan brings structure to each trading session."},
 {position:"0% 100%",title:"Pause. Review. Refocus.",body:"Notice repeated entries and make deliberate decisions."},
 {position:"100% 100%",title:"Learn from your own record",body:"Turn a journal of decisions into focused improvement steps."},
];
const image="/landing-trading.png";
const heroNames=["Focused trader","Journal preview","Dashboard preview"];
const featurePreviews=[
 {image:"dashboard",title:"Dashboard",description:"Balances, performance and recent activity in one view."},
 {image:"journal",title:"Trading Journal",description:"Record entries, exits and the reasons behind each trade."},
 {image:"analytics",title:"Performance Analytics",description:"Review winning and losing days, P&L and consistency."},
 {image:"tracker",title:"Daily Tracker",description:"Track tasks, habits, hydration and daily progress."},
 {image:"papertrading",title:"Paper Trading",description:"Practice entries, stops and targets using virtual funds."},
 {image:"charts",title:"Multi-Chart Workspace",description:"Compare six markets side by side with the Elite plan."},
];
function SlideArrows({previous,next,label}:{previous:()=>void;next:()=>void;label:string}){
 return <><button onClick={previous} aria-label={`Previous ${label}`} className="hero-arrow left-2"><ChevronLeft className="size-5"/></button><button onClick={next} aria-label={`Next ${label}`} className="hero-arrow right-2"><ChevronRight className="size-5"/></button></>;
}
export function LandingPage({signedIn,onPrimary,onSignIn}:{signedIn:boolean;onPrimary:()=>void;onSignIn:()=>void}){
 const [slide,setSlide]=useState(0);
 const [hero,setHero]=useState(0);
 const heroAction=<><button onClick={onPrimary} className="mt-8 inline-flex items-center gap-3 rounded-md bg-primary px-6 py-3.5 text-base font-semibold text-primary-foreground hover:brightness-110">{signedIn?"Open Dashboard":"Start Your Journal"}<ArrowRight className="size-5"/></button><p className="mt-4 text-xs text-muted-foreground">Your process. Your journal. Your progress.</p></>;
 const action=signedIn?"Open Dashboard":"Get Started";
 const moveHero=(direction:number)=>setHero(value=>(value+direction+heroNames.length)%heroNames.length);
 const routineRef=useRef<HTMLDivElement>(null);
 const showRoutine=(index:number)=>{
  const node=routineRef.current;
  if(node)node.scrollTo({left:index*node.clientWidth,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
 };
 const moveRoutine=(direction:number)=>showRoutine((slide+direction+slides.length)%slides.length);
 const heroSwipe=useHorizontalSwipe(moveHero);

 return <div className="min-h-screen bg-background text-foreground">
  <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
    <nav className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-2 sm:flex sm:gap-5 sm:px-8">
      <a href="#top" className="flex min-w-0 items-center font-bold text-lg"><BrandLogo className="landing-brand"/></a>
      <div className={`${signedIn?"flex":"hidden sm:flex"} col-start-2 row-start-1 items-center justify-end gap-2 text-[11px] sm:ml-auto sm:gap-5 sm:text-sm`}>
        <a href="#how-it-helps" className="whitespace-nowrap text-muted-foreground hover:text-foreground">How it helps</a>
        <a href="#features" className="whitespace-nowrap text-muted-foreground hover:text-foreground">Features</a>
      </div>
      {!signedIn && <div className="col-start-2 row-start-1 flex items-center justify-end gap-3 text-xs sm:gap-4 sm:text-sm">
        <button onClick={onSignIn} className="whitespace-nowrap font-medium hover:text-info">Sign in</button>
        <button onClick={onPrimary} className="whitespace-nowrap rounded-md bg-primary px-3 py-2 font-semibold text-primary-foreground">Sign up</button>
      </div>}
    </nav>
  </header>
  <main id="top" style={{backgroundImage:"radial-gradient(ellipse at 85% 8%, #3D59E812, transparent 42%), linear-gradient(155deg, #131317, #171821 60%, #131317)"}}>
   <MarketTicker/>
   <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 pb-12 pt-5 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-start lg:gap-10 lg:pb-16 lg:pt-8">
    <div className={`mx-auto max-w-xl text-center lg:col-start-1 lg:row-start-1 lg:mx-0 lg:text-left`}><p className="hero-purpose mb-3 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-info sm:text-xs"><Activity className="hidden size-4 sm:block"/><span><span className="whitespace-nowrap">Trading Intelligence. Behaviour Analysis.</span><span className="block sm:inline"> Life Discipline</span></span></p><h1 className="text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">Understand <span className="text-info">yourself.</span><br/>Improve every day.</h1><p className="mx-auto mt-4 max-w-lg text-base leading-7 text-muted-foreground sm:text-lg lg:mx-0">Understand your trading patterns and build better habits with your own journal. Let’s make trading simple—trust the process.</p><div className="hidden sm:flex sm:flex-col sm:items-center lg:items-start">{heroAction}</div></div>
    <div className={`relative rounded-2xl border border-border bg-card p-2 shadow-2xl lg:col-start-2 lg:row-start-1`}><div {...heroSwipe} className="hero-slide relative overflow-hidden rounded-xl"><div key={hero} className="hero-slide-content">{hero===0?<div role="img" aria-label="Focused trader reviewing a trading dashboard" className="hero-photo aspect-[4/3] bg-black sm:aspect-[16/10]" style={{backgroundImage:"url(/landing-hero.jpg)",backgroundSize:"cover",backgroundPosition:"center",backgroundRepeat:"no-repeat"}}/>:<ProductPreview journal={hero===1}/>}</div><SlideArrows previous={()=>moveHero(-1)} next={()=>moveHero(1)} label="hero preview"/></div><div className="hero-preview-tabs flex items-center justify-center gap-2 px-2 py-3">{heroNames.map((name,i)=><button key={name} onClick={()=>setHero(i)} aria-label={name} aria-current={hero===i} className={`rounded-md px-2.5 py-1.5 text-[10px] sm:text-xs ${hero===i?"bg-primary text-primary-foreground":"text-muted-foreground hover:bg-surface-alt"}`}>{name}</button>)}</div></div>
    <div className="-mt-8 text-center sm:hidden">{heroAction}</div>
   </section>
   <section id="how-it-helps" className="border-y border-border bg-card/30 py-16"><div className="mx-auto max-w-7xl px-5 sm:px-8"><h2 className="text-center text-3xl font-semibold tracking-tight sm:text-4xl lg:text-left">A better process starts with awareness.</h2><div className="mt-9 grid gap-6 md:grid-cols-2 lg:grid-cols-4">{[{icon:BarChart3,title:"Simplest and Clearest",text:"Built without the clutter, so you can easily track your wins, mistakes, and progress at a glance."},{icon:ShieldCheck,title:"Develop discipline",text:"Make your rules visible, track your decisions, and review where your process needs work."},{icon:Crosshair,title:"Build confidence",text:"Replace guesswork about your own behaviour with a clear record of what happened."},{icon:CheckCircle2,title:"Create better habits",text:"Build repeatable routines with daily tasks, reminders and reflective journaling."}].map(({icon:Icon,title,text})=><article key={title} className="border-l-2 border-primary pl-5"><Icon className="mb-4 size-7 text-info"/><h3 className="text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p></article>)}</div></div></section>
   <section id="features" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
    <div className="mx-auto w-full rounded-2xl border border-border bg-card/40 p-3 sm:p-5 md:max-w-xl">
     <h2 className="mb-4 text-center text-base font-semibold sm:text-lg">Workspace Features</h2>
     <ul className="grid grid-cols-2 gap-x-4 gap-y-2 pl-4 text-xs leading-5 sm:gap-x-8 sm:text-sm">{features.map(title=><li key={title} className="list-disc pl-0.5 marker:text-info">{title}</li>)}</ul>
    </div>
    <div className="mt-10 grid gap-6 md:grid-cols-2">{featurePreviews.map(({image,title,description})=><figure key={image} className="overflow-hidden rounded-2xl border border-border bg-card p-2 shadow-xl"><figcaption className="px-3 pb-4 pt-3"><h3 className="text-base font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p></figcaption><div className="overflow-hidden rounded-xl border border-border bg-background"><img src={`/feature-previews/${image}.jpg`} alt={`${title} — sample preview`} loading="lazy" width="1665" height={image==="charts"?960:740} className="aspect-video w-full object-contain"/></div></figure>)}</div>
   </section>
   <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
    <div className="relative">
     <div ref={routineRef} role="region" aria-label="Trading routine slides" tabIndex={0} onScroll={event=>setSlide(Math.round(event.currentTarget.scrollLeft/event.currentTarget.clientWidth))} onKeyDown={event=>{if(event.target===event.currentTarget&&(event.key==="ArrowRight"||event.key==="ArrowLeft")){event.preventDefault();moveRoutine(event.key==="ArrowRight"?1:-1);}}} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-2xl border border-border bg-card outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {slides.map(s=><article key={s.title} className="grid min-w-0 basis-full shrink-0 snap-start lg:grid-cols-2"><div role="img" aria-label={s.title} className="aspect-[2/1] bg-cover" style={{backgroundImage:`url(${image})`,backgroundSize:"200% 200%",backgroundPosition:s.position}}/><div className="flex flex-col justify-center px-6 py-7 text-center sm:p-12 lg:text-left"><h2 className="text-sm font-semibold uppercase tracking-widest text-info">Build a routine</h2><h3 className="mt-4 text-[clamp(1.125rem,6vw,1.5rem)] font-semibold sm:text-3xl">{s.title}</h3><p className="mt-3 leading-7 text-muted-foreground">{s.body}</p></div></article>)}
     </div>
     <SlideArrows previous={()=>moveRoutine(-1)} next={()=>moveRoutine(1)} label="routine slide"/>
    </div>
    <div className="mt-4 flex items-center justify-center gap-3">{slides.map((s,i)=><button key={s.title} aria-label={`Slide ${i+1}`} aria-current={i===slide} onClick={()=>showRoutine(i)} className={`h-2 w-7 rounded-full ${i===slide?"bg-info":"bg-border"}`}/>)}</div>
   </section>
   <section className="border-y border-primary/30 bg-primary/5 px-5 py-16 text-center"><BookOpen className="mx-auto size-8 text-info"/><h2 className="mt-4 text-3xl font-semibold sm:text-4xl">Make your next session intentional.</h2><p className="mx-auto mt-3 max-w-lg text-muted-foreground">Start recording, reviewing and improving your trading process.</p><button onClick={onPrimary} className="mt-7 inline-flex items-center gap-2 rounded-md bg-primary px-6 py-3 font-semibold text-primary-foreground hover:brightness-110">{action}<ArrowRight className="size-5"/></button></section>
  </main><footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-4 px-5 py-8 text-center text-xs text-muted-foreground sm:justify-between sm:px-8"><span>Discipline Secrets</span><span>Educational journaling tools. No profit guarantees.</span></footer>
 </div>;
}
