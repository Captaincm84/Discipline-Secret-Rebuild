import { useAccountWorkspace } from "@/lib/account-workspace";
import { useJournalReport } from "@/lib/journal-report";
import { readJournalStore } from "@/lib/journal-store";
import { tradingBehaviour } from "@/lib/trading-behaviour";
import { disciplineScore } from "@/lib/discipline-score";
export function DisciplineMeter({date}:{date:string}) {
 const {data}=useAccountWorkspace(), report=useJournalReport();
 const tasks=(data.tasks||[]) as Array<{date:string;done:boolean}>;
 const habits=(data.habits||[]) as Array<{date:string;type:string}>;
 const dayTasks=tasks.filter(t=>t.date===date), dayHabits=habits.filter(h=>h.date===date);
 const entries=report.entries.filter(e=>!e.isSample&&(e.entryDay||e.date)===date);
 const behaviour=tradingBehaviour(entries,report.source);
 const flags=new Set([...behaviour.quick,...behaviour.lossCooldown,...behaviour.overtrading]);
 const review=report.source==="manual"?readJournalStore().days[date]:undefined;
 const status=disciplineScore({tasksDone:dayTasks.filter(t=>t.done).length,tasksTotal:dayTasks.length,water:data.water?.[date]?.count||0,waterGoal:data.water?.[date]?.goal||8,exercise:data.exercise?.[date]||0,goodHabits:dayHabits.filter(h=>h.type==="Good").length,badHabits:dayHabits.filter(h=>h.type==="Bad").length,trades:entries.length,reviewFlags:flags.size,rules:review?.selectedRules?.length||0,mistakes:review?.selectedMistakes?.length||0});
 const colors=["#9f2437","#e44e39","#f49d42","#ebcd32","#72ce3e","#22b56b"];
 const point=(angle:number,r:number)=>[100+Math.cos(angle*Math.PI/180)*r,91+Math.sin(angle*Math.PI/180)*r];
 const needle=point(180+status.score*1.8,57);
 return <div className="flex w-full flex-1 justify-center sm:w-auto" title={status.detail}>
  <svg viewBox="0 0 200 114" className="h-24 w-44" role="img" aria-label={`Discipline meter. ${status.label}, ${status.score} percent. ${status.detail}`}>
   {colors.map((color,i)=>{const a=point(180+i*30+1,76),b=point(180+(i+1)*30-1,76);return <path key={color} d={`M ${a[0]} ${a[1]} A 76 76 0 0 1 ${b[0]} ${b[1]}`} stroke={color} strokeWidth="18" fill="none"/>;})}
   <text x="100" y="61" textAnchor="middle" fill="currentColor" fontSize="12" fontWeight="600">{status.label}</text>
   <line x1="100" y1="91" x2={needle[0]} y2={needle[1]} stroke="#f15b6c" strokeWidth="4" strokeLinecap="round"/>
   <circle cx="100" cy="91" r="6" fill="#f15b6c"/>
   <text x="100" y="111" textAnchor="middle" fill="currentColor" fontSize="10">{status.score}% · Daily progress</text>
  </svg>
 </div>;
}
