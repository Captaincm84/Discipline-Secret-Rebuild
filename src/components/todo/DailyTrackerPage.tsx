import {useAccess} from "@/components/access/AccessContext";
import {useEffect,useRef} from "react";
import {LoaderCircle} from "lucide-react";
import {useDemo} from "@/lib/demo";
import {useTrackerAccess} from "@/lib/tracker-access";
import {LockedFeature} from "@/components/access/LockedFeature";
import {ToDoList} from "./ToDoList";

export function DailyTrackerPage({onUpgrade,onClose}:{onUpgrade:()=>void;onClose:()=>void}) {
 const trial=useTrackerAccess(),{demo}=useDemo(),{plan}=useAccess();
 const started=useRef(false);
 useEffect(()=>{if(!demo&&!started.current){started.current=true;void trial.start();}},[demo,trial.start]);
 if(!demo&&trial.error)return <div className="rounded-xl border border-border bg-card p-5"><h1 className="font-semibold">Daily Tracker{plan==="Free"&&" · 5-day free trial"}</h1><p role="alert" className="mt-2 text-sm text-warning">{trial.error}</p><button onClick={()=>void trial.start()} className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">Retry</button></div>;
 if(!demo&&!trial.allowed){
  if(trial.checking||!trial.access?.startedAt)return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>{plan==="Free"?"Starting your 5-day free trial…":"Checking your Daily Tracker access…"}</p>;
  return <><div className="rounded-xl border border-border bg-card p-5"><h1 className="font-semibold">Daily Tracker</h1><p className="mt-2 text-sm text-muted-foreground">{plan==="Free"?"Your 5-day free trial has ended. Your saved tracker data is preserved.":"A verified paid membership is needed to continue. Your saved tracker data is preserved."}</p></div><LockedFeature title={plan==="Free"?"Your 5-day free trial has ended":"Daily Tracker access required"} description="Choose a paid Pro or Elite membership to continue using Daily Tracker. Your tasks and habits remain saved." onClose={onClose} onUpgrade={onUpgrade}/></>;
 }
 const remaining=trial.access?.expiresAt?Math.max(0,Math.ceil((Date.parse(trial.access.expiresAt)-trial.serverNow)/86400000)):5;
 return <div className="space-y-4">{!demo&&plan==="Free"&&!trial.access?.paid&&<p role="status" className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-info/30 bg-info/10 px-3 py-2 text-xs leading-5 text-info sm:text-sm"><strong>5-day free trial</strong><span>· {remaining} {remaining===1?"day":"days"} remaining</span>{trial.access?.expiresAt&&<span className="w-full break-words sm:w-auto">Ends {new Date(trial.access.expiresAt).toLocaleString()}</span>}</p>}<ToDoList/></div>;
}
