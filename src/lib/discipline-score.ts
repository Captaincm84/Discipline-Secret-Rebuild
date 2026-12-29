type Evidence = { tasksDone:number;tasksTotal:number;water:number;waterGoal:number;exercise:number;goodHabits:number;badHabits:number;trades:number;reviewFlags:number;rules:number;mistakes:number };
export function disciplineScore(e:Evidence) {
 const activity=e.tasksTotal+e.water+e.exercise+e.goodHabits+e.badHabits+e.trades+e.rules+e.mistakes;
 if(!activity)return {score:0,label:"Start today",detail:"Record habits and journal activity to see your progress."};
 const components:number[]=[];
 if(e.tasksTotal)components.push(Math.min(1,e.tasksDone/e.tasksTotal));
 if(e.waterGoal)components.push(Math.min(1,e.water/e.waterGoal));
 components.push(Math.min(1,e.exercise/5));
 if(e.goodHabits+e.badHabits)components.push(e.goodHabits/(e.goodHabits+e.badHabits));
 if(e.trades)components.push(Math.max(0,1-e.reviewFlags/e.trades));
 if(e.rules+e.mistakes)components.push(e.rules/(e.rules+e.mistakes));
 const score=Math.round(components.reduce((a,b)=>a+b,0)/components.length*100);
 const label=score>=85?"Disciplined":score>=70?"On track":score>=50?"Balanced":score>=30?"Learning":score>=15?"Worried":"Needs reset";
 return {score,label,detail:`${e.tasksDone}/${e.tasksTotal} tasks, ${e.water}/${e.waterGoal} glasses, ${e.exercise}/5 activities, ${e.goodHabits} good habits, ${e.badHabits} bad habits, ${e.reviewFlags} flagged journal trades. Based on recorded activity.`};
}
