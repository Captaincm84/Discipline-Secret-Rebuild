import {useTrackerAccess} from "@/lib/tracker-access";
import {useDemo} from "@/lib/demo";
import { readTodoTasks } from "@/lib/journal-store";
import { useEffect } from "react";
import { TODO_CHANGED_EVENT } from "@/lib/journal-store";

type Reminder = {id:string; title:string; date:string; time?:string; done:boolean};
const firedKey="discipline-secrets.todo-fired.v1";
export function TaskAlarms() {
  const {demo}=useDemo();
  const tracker=useTrackerAccess();
  useEffect(()=>{
    if(demo||!tracker.allowed)return;
    const check=()=>{
      try {
        const now=new Date();
        const day=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
        const tasks:Reminder[]=readTodoTasks<Reminder>();
        const fired:Record<string,boolean>=JSON.parse(localStorage.getItem(firedKey)||"{}");
        const next=tasks.filter(t=>!t.done&&t.date===day&&t.time&&new Date(`${t.date}T${t.time}:00`).getTime()<=now.getTime()&&!fired[`${t.id}:${t.date}:${t.time}`]);
        if(!next.length)return;
        for(const task of next) fired[`${task.id}:${task.date}:${task.time}`]=true;
        localStorage.setItem(firedKey,JSON.stringify(fired));

        for(const task of next) window.dispatchEvent(new CustomEvent("discipline-alert",{detail:{id:"task:"+task.id+":"+task.date+":"+task.time,title:"Task reminder",message:task.title+" · "+task.time}}));

      } catch {}
    };
    check(); const timer=window.setInterval(check,10000);
    window.addEventListener(TODO_CHANGED_EVENT,check);
    return ()=>{window.clearInterval(timer);window.removeEventListener(TODO_CHANGED_EVENT,check);};
  },[demo,tracker.allowed]);
  return null;
}
