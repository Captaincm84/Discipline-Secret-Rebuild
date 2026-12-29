type Evidence = { tasksDone:number;tasksTotal:number;water:number;waterGoal:number;exercise:number;goodHabits:number;badHabits:number;trades:number;reviewFlags:number;rules:number;mistakes:number;overallProfit?:number;dailyProfit?:number;overtrading?:boolean;qtyExceed?:boolean;dailyTrackerFilled?:boolean };
export function journalFillWarnings(rows:Array<{reason:string;confirmation:string;correction:string}>) {
 if(!rows.length)return [];
 return (["reason","confirmation","correction"] as const).map(key=>({key,rate:rows.filter(row=>row[key]?.trim()&&!/^(-|n\/a)$/i.test(row[key].trim())).length/rows.length})).filter(column=>column.rate<=.5);
}
export function disciplineScore(e:Evidence) {
 const activity=e.tasksTotal+e.water+e.exercise+e.goodHabits+e.badHabits+e.trades+e.rules+e.mistakes;
 if(!activity && !e.overtrading && !e.qtyExceed)return {score:0,label:"Start today",detail:"Record habits and journal activity to see your progress."};
 const components:number[]=[];
 if(e.tasksTotal)components.push(Math.min(1,e.tasksDone/e.tasksTotal));
 if(e.waterGoal)components.push(Math.min(1,e.water/e.waterGoal));
 components.push(Math.min(1,e.exercise/5));
 if(e.goodHabits+e.badHabits)components.push(e.goodHabits/(e.goodHabits+e.badHabits));
 if(e.trades)components.push(Math.max(0,1-e.reviewFlags/e.trades));
 if(e.rules+e.mistakes)components.push(e.rules/(e.rules+e.mistakes));
 let score=Math.round(components.reduce((a,b)=>a+b,0)/components.length*100);
 let label=score>=85?"Disciplined":score>=70?"On track":score>=50?"Balanced":score>=30?"Learning":score>=15?"Worried":"Need Reset";
 const someTracker=e.tasksTotal+e.water+e.exercise+e.goodHabits+e.badHabits>0;
 const complete=e.dailyTrackerFilled ?? (e.tasksTotal>0&&e.tasksDone===e.tasksTotal&&e.water>=e.waterGoal&&e.exercise>=5&&e.goodHabits>0);
 // Adverse journal signals take precedence over profitable results.
 if(e.overtrading&&e.qtyExceed&&!someTracker){label="Need Reset";score=Math.min(score,14);}
 else if(Boolean(e.overtrading)!==Boolean(e.qtyExceed)&&!complete){label="Worried";score=Math.min(score,29);}
 else if(e.overtrading&&e.qtyExceed){label="Worried";score=Math.min(score,29);}
 else if(e.overallProfit!==undefined){
   if(e.overallProfit>0&&complete){label="Disciplined";score=Math.max(score,85);}
   else if(e.overallProfit>0&&someTracker){label="On track";score=Math.max(70,Math.min(score,84));}
   else if((e.dailyProfit||0)>0&&someTracker){label="Balanced";score=Math.max(50,Math.min(score,69));}
   else {label=someTracker?"Learning":"Start today";score=Math.min(score,49);}
 }
 return {score,label,detail:`${e.tasksDone}/${e.tasksTotal} tasks, ${e.water}/${e.waterGoal} glasses, ${e.exercise}/5 activities, ${e.goodHabits} good habits, ${e.badHabits} bad habits, ${e.reviewFlags} flagged journal trades. Based on recorded activity.`};
}
