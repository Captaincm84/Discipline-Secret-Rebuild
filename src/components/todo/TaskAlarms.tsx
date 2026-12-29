import {tasksDueNow} from "@/lib/notification-feed";
import {supabaseAuth} from "@/lib/supabase";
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
        const tasks:Reminder[]=readTodoTasks<Reminder>();
        const key=firedKey+":"+(supabaseAuth.readSession()?.user.id||"local");
        const fired:Record<string,boolean>=JSON.parse(localStorage.getItem(key)||"{}");
        const next=tasksDueNow(tasks,now.getTime()).filter(t=>!fired[`${t.id}:${t.date}:${t.time}`]);
        if(!next.length)return;
        for(const task of next) fired[`${task.id}:${task.date}:${task.time}`]=true;
        localStorage.setItem(key,JSON.stringify(fired));

        for(const task of next) window.dispatchEvent(new CustomEvent("discipline-alert",{detail:{id:"task:"+task.id+":"+task.date+":"+task.time,title:"Task reminder",message:task.title+" · "+task.time}}));

      } catch {}
    };
    check(); const timer=window.setInterval(check,10000);
    window.addEventListener(TODO_CHANGED_EVENT,check);
    return ()=>{window.clearInterval(timer);window.removeEventListener(TODO_CHANGED_EVENT,check);};
  },[demo,tracker.allowed]);
  return null;
}
