import {useJournalHintSettings} from "@/lib/journal-hint-settings";
import {useEffect,useRef} from "react";
import {isActiveTrackerHabit} from "@/lib/tracker-habits";
import { CircleAlert } from "lucide-react";
import {useDemo} from "@/lib/demo";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { useJournalReport } from "@/lib/journal-report";
import { tradingBehaviour } from "@/lib/trading-behaviour";
import { disciplineScore,journalFillWarnings } from "@/lib/discipline-score";
export function DisciplineMeter({date}:{date:string}) {
 const scoreInfo=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{
  const closeOutside=(event:PointerEvent)=>{if(event.target instanceof Node&&!scoreInfo.current?.contains(event.target)&&scoreInfo.current)scoreInfo.current.open=false;};
  const closeEscape=(event:KeyboardEvent)=>{if(event.key==="Escape"&&scoreInfo.current)scoreInfo.current.open=false;};
  document.addEventListener("pointerdown",closeOutside);document.addEventListener("keydown",closeEscape);
  return()=>{document.removeEventListener("pointerdown",closeOutside);document.removeEventListener("keydown",closeEscape);};
 },[]);
 useEffect(()=>{if(scoreInfo.current)scoreInfo.current.open=false;},[date]);
 const {demo}=useDemo();
 const {data}=useAccountWorkspace(), report=useJournalReport();
 const tasks=(data.tasks||[]) as Array<{date:string;done:boolean}>;
 const habits=(data.habits||[]) as Array<{date:string;type:string;title:string}>;
 const dayTasks=tasks.filter(t=>t.date===date), dayHabits=habits.filter(h=>h.date===date&&isActiveTrackerHabit(h.title));
 const entries=report.entries.filter(e=>(demo||!e.isSample)&&e.date===date);
 const hintSettings=useJournalHintSettings();
 const behaviour=tradingBehaviour(entries,report.source,hintSettings.rules);
 const flags=new Set([...behaviour.quick,...behaviour.lossRecovery,...behaviour.revenge,...behaviour.overtrading,...behaviour.qtyExceed]);
 const status=disciplineScore({tasksDone:dayTasks.filter(t=>t.done).length,tasksTotal:dayTasks.length,water:data.water?.[date]?.count||0,waterGoal:data.water?.[date]?.goal||8,exercise:data.exercise?.[date]||0,goodHabits:dayHabits.filter(h=>h.type==="Good").length,badHabits:dayHabits.filter(h=>h.type==="Bad").length,trades:entries.length,reviewFlags:flags.size,rules:dayHabits.filter(h=>h.type==="Good").length,mistakes:dayHabits.filter(h=>h.type==="Bad").length,overallProfit:report.entries.filter(e=>demo||!e.isSample).reduce((n,e)=>n+e.trade.profit,0),dailyProfit:entries.reduce((n,e)=>n+e.trade.profit,0),overtrading:behaviour.overtrading.size>0,qtyExceed:behaviour.qtyExceed.size>0||entries.some(e=>/qty exceed/i.test(e.trade.correction))});
 const missing=journalFillWarnings(entries.map(e=>e.trade));
 const warning=missing.map(x=>`${x.key === "confirmation"?"Confirmations":x.key === "correction"?"Corrections":"Reason"}: ${Math.round(x.rate*100)}% filled`).join(" · ");
 const colors=["#9f2437","#e44e39","#f49d42","#ebcd32","#72ce3e","#22b56b"];
 const point=(angle:number,r:number)=>[100+Math.cos(angle*Math.PI/180)*r,91+Math.sin(angle*Math.PI/180)*r];
 const needle=point(180+status.score*1.8,57);
 return <div className="flex w-full flex-1 flex-col items-center justify-center sm:w-auto">
  <svg viewBox="0 0 200 114" className="h-24 w-44" role="img" aria-label={`Discipline meter. ${status.label}, ${status.score} percent. ${status.detail}`}>
   {colors.map((color,i)=>{const a=point(180+i*30+1,76),b=point(180+(i+1)*30-1,76);return <path key={color} d={`M ${a[0]} ${a[1]} A 76 76 0 0 1 ${b[0]} ${b[1]}`} stroke={color} strokeWidth="18" fill="none"/>;})}
   <text x="100" y="61" textAnchor="middle" fill="currentColor" fontSize="12" fontWeight="600">{status.label}</text>
   <line x1="100" y1="91" x2={needle[0]} y2={needle[1]} stroke="#f15b6c" strokeWidth="4" strokeLinecap="round"/>
   <circle cx="100" cy="91" r="6" fill="#f15b6c"/>
   <text x="100" y="111" textAnchor="middle" fill="currentColor" fontSize="10">{status.score}% · Daily progress</text>
  </svg>
  <details ref={scoreInfo} className="group relative mt-1 text-center text-[10px] text-muted-foreground"><summary className="cursor-pointer text-info">How this score works</summary><div className="absolute left-1/2 top-full z-30 mt-2 w-64 -translate-x-1/2 rounded-lg border border-border bg-card p-3 text-left text-xs shadow-xl"><ul className="list-disc space-y-1.5 pl-4"><li>Complete your daily tasks.</li><li>Reach your water goal and finish 5 exercise activities.</li><li>Tick good habits and honestly record bad habits.</li><li>Fill journal Reason, Confirmation and Correction to clear missing-data warnings.</li><li>Review journal alerts: they can lower your score.</li></ul><p className="mt-2 border-t border-border pt-2 text-[11px] leading-4">100% also needs positive overall journal P&amp;L, no bad habits and no journal flags. Without positive overall P&amp;L, the score is capped at 49% (or 69% with a profitable day).</p></div></details>

  {missing.length>0&&<div className="group relative flex justify-center"><button type="button" aria-label="Incomplete journal columns" aria-describedby="track-meter-warning" className="rounded-full p-1 text-loss focus-visible:outline-2 focus-visible:outline-loss"><CircleAlert className="size-5 animate-pulse"/></button><div id="track-meter-warning" role="tooltip" className="pointer-events-none absolute top-full z-30 hidden w-64 rounded-lg border border-loss/40 bg-card p-3 text-center text-xs shadow-lg group-hover:block group-focus-within:block"><strong className="text-loss">Complete your journal and tracker</strong><p className="mt-1">{warning}. Fill these columns and your daily habits to make the Track Meter more useful.</p></div></div>}

 </div>;
}
