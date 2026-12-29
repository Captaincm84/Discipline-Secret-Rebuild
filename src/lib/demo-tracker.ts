/** Deliberately unfinished sample activity; demo progress should feel achievable. */
export function createDemoTracker(dates:string[]) {
 return {
  tasks:dates.flatMap((date,index)=>[
   {id:"demo-plan-"+date,date,title:"Review trading plan",done:true,priority:"High"},
   {id:"demo-break-"+date,date,title:"Take a screen break",done:index%4===1,priority:"Medium"},
   {id:"demo-review-"+date,date,title:"Review journal notes",done:index%3!==0,priority:"Medium"},
  ]),
  water:Object.fromEntries(dates.map((date,index)=>[date,{count:5+index%2,goal:8}])),
  exercise:Object.fromEntries(dates.map(date=>[date,3])),
  exerciseActivities:Object.fromEntries(dates.map(date=>[date,["Walking","Cycling","Strength"]])),
  habits:dates.flatMap(date=>[
   ...["Followed Rules","No Quick Trades","Quantity Control","Learning"].map((title,i)=>({id:"demo-habit-"+date+"-"+i,date,title,type:"Good"})),
   {id:"demo-habit-screen-"+date,date,title:"Excessive Screen Time",type:"Bad"},
  ]),
 };
}
