import { Activity, CheckCircle2, Droplets, type LucideIcon } from "lucide-react";

export function dailyProgress(tasksDone: number, tasksTotal: number, water: number, waterGoal: number, exercise: number) {
  const ratio = (n: number, total: number) => total > 0 ? Math.max(0, Math.min(1, n / total)) : 0;
  return Math.round((ratio(tasksDone, tasksTotal) + ratio(water, waterGoal) + ratio(exercise, 5)) / 3 * 100);
}
function Ring({ icon: Icon, label, count, total, color }: { icon: LucideIcon; label: string; count: number; total: number; color: string }) {
  const percent = total ? Math.max(0, Math.min(100, Math.round(count / total * 100))) : 0;
  return <div className="flex min-w-0 flex-col items-center gap-1 text-center">
    <div className="grid size-16 place-items-center rounded-full p-[4px] sm:size-[76px]" style={{ background: `conic-gradient(${color} ${percent}%, var(--border) 0)`, boxShadow: `0 0 14px color-mix(in srgb, ${color} 45%, transparent)` }}>
      <div className="grid size-full content-center justify-items-center rounded-full bg-card"><Icon className="size-5" style={{ color }}/><b className="text-xs">{percent}%</b></div>
    </div>
    <span className="text-xs font-medium" style={{ color }}>{label}</span><span className="text-[11px] text-muted-foreground">{count} / {total}</span>
  </div>;
}
export function DailyProgress({ tasksDone, tasksTotal, water, waterGoal, exercise }: { tasksDone: number; tasksTotal: number; water: number; waterGoal: number; exercise: number }) {
  return <section className="rounded-xl border border-border bg-card p-3.5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Daily Progress</h3>
      <span className="rounded-full border border-border px-2 py-1 text-xs font-semibold text-info">Overall {dailyProgress(tasksDone, tasksTotal, water, waterGoal, exercise)}%</span></div>
    <div className="mt-4 grid grid-cols-3 gap-2">
      <Ring icon={CheckCircle2} label="Tasks done" count={tasksDone} total={tasksTotal} color="var(--profit)"/>
      <Ring icon={Droplets} label="Water" count={water} total={waterGoal} color="#38bdf8"/>
      <Ring icon={Activity} label="Exercise" count={exercise} total={5} color="var(--warning)"/>
    </div>
  </section>;
}
