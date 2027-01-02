import {usePageTab} from "@/lib/page-navigation";
import {isActiveTrackerHabit} from "@/lib/tracker-habits";
import {useDemo,demoDate} from "@/lib/demo";
import { DisciplineMeter } from "./DisciplineMeter";
import { dailyProgress, DailyProgress } from "@/components/todo/DailyProgress";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { useState, type FormEvent } from "react";
import { Bell, Droplets, Dumbbell, Activity, Bike, Footprints, PersonStanding, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Circle, Clock3, ListTodo, Plus, ClipboardCheck, Hourglass, GlassWater, BarChart3, Leaf, Pencil, Lightbulb, ThumbsDown, ThumbsUp, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TODO_CHANGED_EVENT } from "@/lib/journal-store";

function JumpingJacks({className}: {className?: string}) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="4" r="2"/><path d="M4 5l8 6 8-6M12 11v5m0 0-6 6m6-6 6 6"/></svg>;
}
const exerciseIcons = [{Icon:Footprints,name:"Walking"},{Icon:Bike,name:"Cycling"},{Icon:Dumbbell,name:"Strength"},{Icon:PersonStanding,name:"Stretching"},{Icon:JumpingJacks,name:"Jumping jacks"}];

const habitLabel=(name:string)=>name==="Good Water Intake"?"Proper hydration":name==="Excessive Screen Time"?"Excess Screen Time":name;
const HABIT_NAMES=["No Quick Trades","Minimum Trades","Session Based Trade","Quantity Control","Exercise","Good Water Intake","Reading","Learning","Early Entries","Revenge Trading","Loss Recovery","Excessive Screen Time","Junk Food","Cheat Day","Laziness"];
type Priority = "High" | "Medium" | "Low";
type Task = { id: string; title: string; date: string; priority: Priority; done: boolean; time?: string };
type Habit = { id: string; title: string; date: string; type: "Good" | "Bad" };
const STORAGE_KEY = "discipline-secrets.todo-tasks.v1";
const WATER_KEY = "discipline-secrets.water.v1";
type Water = { count: number; goal: number; unit?: "glasses" | "litres" };
function readWater(): Record<string,Water> { try { return JSON.parse(localStorage.getItem(WATER_KEY)||"{}"); } catch { return {}; } }
const HABIT_KEY = "discipline-secrets.todo-habits.v1";
const dateKey = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
const today = () => dateKey(new Date());
const niceDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });
const shiftDate = (date: string, amount: number) => { const value = new Date(`${date}T12:00:00`); value.setDate(value.getDate() + amount); return dateKey(value); };
function readTasks(): Task[] { try { const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(raw) ? raw.map((task) => ({ ...task, priority: task.priority || "Medium" })) as Task[] : []; } catch { return []; } }
function readHabits(): Habit[] { try { const value: unknown = JSON.parse(localStorage.getItem(HABIT_KEY) || "[]"); return Array.isArray(value) ? value as Habit[] : []; } catch { return []; } }
function Stat({ icon: Icon, label, value, className }: { icon: typeof ListTodo; label: string; value: string; className?: string }) { return <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border bg-card p-3"><span className={cn("planner-stat-icon flex size-10 shrink-0 items-center justify-center rounded-xl", className)}><Icon className="size-6" strokeWidth={2.3}/></span><div className="min-w-0"><p className="text-[11px] leading-tight text-muted-foreground">{label}</p><p className="text-xl font-bold tabular-nums leading-tight">{value}</p></div></div>; }

export function ToDoList() {
  const {demo}=useDemo();
  const [trackerTab,setTrackerTab]=usePageTab("Daily Tracker",["Tasks","Habits","Water","Exercise"] as const,"Tasks");
  const workspace = useAccountWorkspace();
  const tasks = (workspace.data.tasks || []) as Task[];
  const habits = (workspace.data.habits || []) as Habit[];
  const setTasks = (fn: (old: Task[]) => Task[]) => workspace.update({ tasks: fn(tasks) });
  const setHabits = (fn: (old: Habit[]) => Habit[]) => workspace.update({ habits: fn(habits) });
  const [date, setDate] = useState(demo?demoDate():today());
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [time, setTime] = useState("");
  const water = workspace.data.water || {};
  const setWater = (fn: (old: Record<string,Water>) => Record<string,Water>) => workspace.update({ water: fn(water) });
  const [editing, setEditing] = useState<string | null>(null);
  const exercise = workspace.data.exercise?.[date] || 0;
  const selectedExercises = workspace.data.exerciseActivities?.[date] ?? exerciseIcons.slice(0, exercise).map(item => item.name);
  const toggleExercise = (name: string) => {
    const next = selectedExercises.includes(name) ? selectedExercises.filter(item => item !== name) : [...selectedExercises, name];
    workspace.update({ exercise: { ...workspace.data.exercise, [date]: next.length }, exerciseActivities: { ...workspace.data.exerciseActivities, [date]: next } });
  };
  const goal = Math.max(1, Math.round(water[date]?.goal || 8));
  const intake: Water = {count:Math.min(goal,water[date]?.count || 0),goal,unit:water[date]?.unit || "glasses"};
  const updateWater=(next:Water)=>setWater(all=>({...all,[date]:next}));
  const dayTasks = tasks.filter((task) => task.date === date);
  const dayHabits = habits.filter((habit) => habit.date === date&&isActiveTrackerHabit(habit.title));
  const completed = dayTasks.filter((task) => task.done).length;
  const resetForm = () => { setTitle(""); setPriority("Medium"); setTime(""); setEditing(null); };
  const saveTask = (event: FormEvent) => { event.preventDefault(); const cleanTitle = title.trim(); if (!cleanTitle) return; if (time && "Notification" in window && Notification.permission === "default") void Notification.requestPermission().catch(()=>{}); if (editing) setTasks((all) => all.map((task) => task.id === editing ? { ...task, title: cleanTitle, date, priority, time } : task)); else setTasks((all) => [{ id: crypto.randomUUID(), title: cleanTitle, date, priority, time, done: false }, ...all]); resetForm(); };

  const beginEdit = (task: Task) => { setEditing(task.id); setTitle(task.title); setDate(task.date); setPriority(task.priority); setTime(task.time||""); };

  return <div className="planner mx-auto max-w-7xl space-y-4"><div className="planner-heading flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-5"><div className="w-full text-center sm:w-auto sm:text-left"><h1 className="text-xl font-bold sm:text-2xl">Stay Consistent</h1><p className="mt-1 text-xs text-muted-foreground">Track, build habits and improve daily.</p></div>
    <DisciplineMeter date={date}/>
    <div className="flex w-full flex-wrap items-center justify-center gap-3 sm:w-auto sm:justify-end"><div className="flex items-center gap-1.5 rounded-xl border border-border bg-card p-1"><button aria-label="Previous day" onClick={() => setDate(shiftDate(date, -1))} className="rounded-md p-2 hover:bg-surface-alt"><ChevronLeft className="size-4"/></button><label className="flex items-center gap-2 px-1.5"><CalendarDays className="size-4 text-info"/><input aria-label="Task date" type="date" value={date} onChange={(event) => { setDate(event.target.value); setEditing(null); }} className="w-[132px] bg-transparent text-xs outline-none"/></label><button aria-label="Next day" onClick={() => setDate(shiftDate(date, 1))} className="rounded-md p-2 hover:bg-surface-alt"><ChevronRight className="size-4"/></button></div></div></div>
    <section className="tracker-progress surface-panel">
      <div className="tracker-overall"><div className="tracker-overall-ring" style={{background:`conic-gradient(var(--info) ${dailyProgress(completed,dayTasks.length,intake.count,intake.goal,exercise)}%, var(--border) 0)`}}><span>{dailyProgress(completed,dayTasks.length,intake.count,intake.goal,exercise)}%</span></div><div><h2 className="text-lg font-semibold">Daily progress</h2><p className="mt-1 text-xs text-muted-foreground">Tasks, water and exercise</p></div></div>
      {[{label:"Tasks",Icon:ClipboardCheck,count:completed,total:dayTasks.length},{label:"Water",Icon:Droplets,count:intake.count,total:intake.goal},{label:"Exercise",Icon:Activity,count:exercise,total:5}].map(({label,Icon,count,total})=><div key={label} className="tracker-progress-item"><Icon className="size-6 text-info"/><div><h3 className="text-sm font-medium">{label}</h3><p className="mt-1 text-xl font-semibold">{count} / {total}</p></div><div className="tracker-mini-track"><span style={{width:`${total?Math.min(100,count/total*100):0}%`}}/></div></div>)}
    </section>
    <section className="tracker-workspace surface-panel">
      <div role="tablist" aria-label="Daily Tracker sections" className="segmented-control tracker-tabs">{(["Tasks","Habits","Water","Exercise"] as const).map(tab=><button key={tab} type="button" role="tab" aria-selected={trackerTab===tab} onClick={()=>setTrackerTab(tab)}>{tab}</button>)}</div>
      <div role="tabpanel" aria-label={trackerTab} className="mt-5">
{trackerTab==="Tasks"&&<div className="space-y-4">    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4"><Stat icon={ClipboardCheck} label="Total tasks" value={String(dayTasks.length)} className="text-info"/><Stat icon={CheckCircle2} label="Completed" value={String(completed)} className="text-profit"/><Stat icon={Hourglass} label="Pending" value={String(dayTasks.length - completed)} className="text-warning"/><Stat icon={Clock3} label="Timed tasks" value={String(dayTasks.filter(task=>task.time).length)} className="text-warning"/></div>
<section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card"><div className="border-b border-border p-3"><h3 className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck className="size-5 text-info"/>Daily Tasks</h3><p className="mt-0.5 text-[11px] text-muted-foreground">{niceDate(date)} · Priority is independent from habit tracking.</p><form onSubmit={saveTask} className="mt-3 flex flex-wrap items-stretch gap-2"><input disabled={demo} aria-label="Task title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={editing ? "Edit task" : "Add a daily task…"} className="min-w-[150px] flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary"/><select disabled={demo} aria-label="Task priority" value={priority} onChange={(event) => setPriority(event.target.value as Priority)} className="rounded-md border border-input bg-background px-2.5 py-2 text-sm font-medium"><option>High</option><option>Medium</option><option>Low</option></select><label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-2 text-xs text-muted-foreground focus-within:border-primary focus-within:ring-0" title="Optional time; automatically enables reminder" onClick={event=>{const input=event.currentTarget.querySelector("input"); if(!input||input.disabled)return; input.focus();try{if(typeof input.showPicker==="function"){input.showPicker();event.preventDefault();}else input.focus();}catch{input.focus();}}}><Bell className="size-4 shrink-0 text-info"/><span className="whitespace-nowrap">Time</span><input disabled={demo} aria-label="Optional task reminder time" type="time" value={time} onChange={e=>setTime(e.target.value)} className="task-time-input min-w-0 cursor-pointer border-0 bg-transparent py-2 text-foreground outline-none ring-0 focus:border-0 focus:outline-none focus:ring-0"/></label><button type="submit" disabled={demo||!title.trim()} className="inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">{editing ? <Check className="size-4"/> : <Plus className="size-4"/>}{editing ? "Save" : "Add Task"}</button>{editing && <button type="button" onClick={resetForm} aria-label="Cancel edit" className="rounded-md border border-border p-2 text-muted-foreground hover:bg-surface-alt"><X className="size-4"/></button>}</form></div>
        <ul className="divide-y divide-border">{dayTasks.map((task) => <li key={task.id} className="flex min-w-0 items-center gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-4"><button disabled={demo} aria-label={task.done ? `Mark ${task.title} pending` : `Mark ${task.title} complete`} aria-pressed={task.done} onClick={() => setTasks((all) => all.map((item) => item.id === task.id ? { ...item, done: !item.done } : item))} className="shrink-0">{task.done ? <CheckCircle2 className="size-5 text-profit"/> : <Circle className="size-5 text-muted-foreground"/>}</button><div className="min-w-0 flex-1"><p className={cn("truncate text-sm font-medium", task.done && "text-muted-foreground line-through")}>{task.title}</p>{task.time&&<span className="flex items-center gap-1 text-xs text-muted-foreground"><Bell className="size-3"/>{task.time}</span>}</div><span className={cn("shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold", task.priority === "High" ? "bg-loss/15 text-loss" : task.priority === "Medium" ? "bg-warning/15 text-warning" : "bg-profit/15 text-profit")}>{task.priority}</span><button disabled={demo} aria-label={`Edit ${task.title}`} onClick={() => beginEdit(task)} className="rounded p-1.5 text-muted-foreground hover:bg-surface-alt hover:text-foreground">Edit</button><button disabled={demo} aria-label={`Delete ${task.title}`} onClick={() => { setTasks((all) => all.filter((item) => item.id !== task.id)); if (editing === task.id) resetForm(); }} className="rounded p-1.5 text-muted-foreground hover:bg-loss/10 hover:text-loss"><Trash2 className="size-4"/></button></li>)}{dayTasks.length === 0 && <li className="flex flex-col items-center gap-2 p-6 text-center text-sm text-muted-foreground"><ClipboardCheck className="size-9 text-info/70"/>No tasks for this date. Add one above.</li>}</ul></section></div>}
{trackerTab==="Habits"&&<>      <section className="rounded-xl border border-border bg-card p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><Leaf className="size-5 text-profit"/>Daily Habits</h3><fieldset disabled={demo} className="mt-3 grid grid-cols-2 gap-3 sm:gap-5 disabled:opacity-80">{([
        ["Good","Good Habits",["No Quick Trades","Minimum Trades","Session Based Trade","Quantity Control","Exercise","Good Water Intake","Reading","Learning"]],
        ["Bad","Bad Habits",["Early Entries","Revenge Trading","Loss Recovery","Excessive Screen Time","Junk Food","Cheat Day","Laziness"]]
      ] as const).map(([type,heading,options])=><div key={type}><h4 className={cn("mb-3 text-sm font-semibold",type==="Good"?"text-profit":"text-loss")}>{heading}</h4><div className="space-y-3">{[...options].sort((a,b)=>habitLabel(b).length-habitLabel(a).length||a.localeCompare(b)).map(name=><label key={name} className="flex items-start gap-2 text-xs"><input type="checkbox" checked={dayHabits.some(h=>h.type===type&&(h.title===name||(name==="No Quick Trades"&&h.title==="Gap Between Trades (No Quick Trades)")))} onChange={e=>setHabits(all=>e.target.checked?[...all,{id:crypto.randomUUID(),date,type,title:name}]:all.filter(h=>!(h.date===date&&h.type===type&&(h.title===name||(name==="No Quick Trades"&&h.title==="Gap Between Trades (No Quick Trades)")))))} className="mt-0.5 size-4 shrink-0 accent-primary"/>{habitLabel(name)}</label>)}</div></div>)}</fieldset>
        {dayHabits.some(h=>!HABIT_NAMES.includes(h.title)&&h.title!=="Gap Between Trades (No Quick Trades)")&&<details className="mt-4 text-xs text-muted-foreground"><summary>Previously recorded habits</summary>{dayHabits.filter(h=>!HABIT_NAMES.includes(h.title)&&h.title!=="Gap Between Trades (No Quick Trades)").map(h=><p key={h.id} className="mt-2">{habitLabel(h.title)} · {h.type}</p>)}</details>}
      </section></>}
{trackerTab==="Water"&&<>    <section className="water-card"><Droplets className="planner-main-icon size-6 text-info"/><div className="min-w-[125px]"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">Water Intake</h3><label className="flex items-center gap-1 text-xs"><input disabled={demo} aria-label="Daily water goal" type="number" min={intake.unit==="litres"?.25:1} step={intake.unit==="litres"?.25:1} value={intake.unit==="litres"?intake.goal/4:intake.goal} onChange={e=>{const n=Number(e.target.value);if(n>0 && Number.isFinite(n)){const goal=Math.max(1,Math.min(400,Math.round(n*(intake.unit==="litres"?4:1))));updateWater({...intake,goal,count:Math.min(goal,intake.count)});}}} className="w-16 rounded border border-border bg-background px-2 py-1"/><select disabled={demo} aria-label="Water goal unit" value={intake.unit} onChange={e=>updateWater({...intake,unit:e.target.value as "glasses"|"litres"})} className="rounded border border-border bg-background px-1 py-1"><option value="glasses">glasses</option><option value="litres">Ltr</option></select></label></div><span className="text-xs text-muted-foreground">{intake.unit==="litres"?intake.count/4:intake.count} / {intake.unit==="litres"?intake.goal/4:intake.goal} {intake.unit==="litres"?"Ltr":"glasses"} · 1 glass = 250 ml</span></div><div className="water-glasses" aria-label={`${intake.count} glasses of water`}>
      {Array.from({length:intake.goal},(_,i)=><button disabled={demo} key={i} type="button" aria-label={`Set water intake to ${i+1} glasses`} aria-pressed={i<intake.count} onClick={()=>updateWater({...intake,count:intake.count===i+1?i:i+1})} className="water-glass">
        <GlassWater className={cn("size-6",i<intake.count?"fill-sky-400/35 text-sky-400":"text-muted-foreground/45")} strokeWidth={1.6}/><span>{i+1}</span>
      </button>)}
    </div></section>
</>}
{trackerTab==="Exercise"&&<>    <section className="exercise-card">
      <Activity className="planner-main-icon size-6 text-profit"/>
      <div className="min-w-[125px]"><h3 className="text-sm font-semibold">Exercise</h3><span className="text-xs text-muted-foreground">{exercise} / 5 activity ticks</span></div>
      <div className="exercise-icons">
        {exerciseIcons.map(({Icon,name},i)=><button disabled={demo} key={i} type="button" aria-label={`Toggle ${name}`} aria-pressed={selectedExercises.includes(name)} onClick={()=>toggleExercise(name)} className="flex min-w-14 flex-col items-center gap-1 rounded-md px-1 py-1 hover:bg-surface-alt focus-visible:ring-2 focus-visible:ring-profit"><Icon className={cn("size-6",selectedExercises.includes(name)?"text-profit":"text-muted-foreground/45")}/><span className="text-[10px] text-muted-foreground">{name}</span></button>)}
      </div>
    </section>
</>}
</div></section>
<p className="text-xs text-muted-foreground">Tasks, habits, hydration and exercise sync to your account. Keep the website open for reminders.</p>
  </div>;
}
