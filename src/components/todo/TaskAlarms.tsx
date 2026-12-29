import { readTodoTasks } from "@/lib/journal-store";
import { useEffect, useState } from "react";
import { Bell, X } from "lucide-react";
import { TODO_CHANGED_EVENT } from "@/lib/journal-store";

type Reminder = {id:string; title:string; date:string; time?:string; done:boolean};
const firedKey="discipline-secrets.todo-fired.v1";
export function TaskAlarms() {
  const [alerts,setAlerts]=useState<Reminder[]>([]);
  useEffect(()=>{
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
        setAlerts(old=>[...old,...next]);
        for(const task of next) window.dispatchEvent(new CustomEvent("discipline-alert",{detail:{id:"task:"+task.id+":"+task.date+":"+task.time,title:"Task reminder",message:task.title+" · "+task.time}}));
        if("Notification" in window&&Notification.permission==="granted") for(const task of next) { try {new Notification("Daily task reminder",{body:task.title,tag:task.id});}catch{} }
      } catch {}
    };
    check(); const timer=window.setInterval(check,10000);
    window.addEventListener(TODO_CHANGED_EVENT,check);
    return ()=>{window.clearInterval(timer);window.removeEventListener(TODO_CHANGED_EVENT,check);};
  },[]);
  return <div className="fixed bottom-5 right-5 z-[100] flex max-w-[90vw] flex-col gap-2" aria-live="polite">{alerts.map((task,i)=><div key={task.id+i} className="flex items-center gap-3 rounded-lg border border-info bg-card p-4 shadow-xl"><Bell className="size-5 text-info"/><div><b className="text-sm">Task reminder · {task.time}</b><p className="text-sm">{task.title}</p></div><button aria-label="Dismiss reminder" onClick={()=>setAlerts(a=>a.filter(t=>t!==task))}><X className="size-4"/></button></div>)}</div>;
}
