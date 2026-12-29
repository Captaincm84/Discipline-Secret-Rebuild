import { useCallback, useEffect, useRef, useState } from "react";
import { Wind } from "lucide-react";
import { BREATH_MS, CYCLE_MS, EXHALE_MS, HOLD_MS, INHALE_MS, MIN_SCALE, ringOpacityAt, ringProgressAt, snapshotAt, type BreathPhase } from "@/lib/breathing";

type ExerciseStatus = "idle" | "running" | "paused";
const phases = [
  { name: "Inhale", color: "#7dd3fc", duration: INHALE_MS },
  { name: "Hold", color: "#c4b5fd", duration: HOLD_MS },
  { name: "Exhale", color: "#86efac", duration: EXHALE_MS },
];
const segmentLength = (index: number) => phases[index].duration / BREATH_MS * 100 - 2;

export function RelaxingExercise() {
  const [status, setStatus] = useState<ExerciseStatus>("idle");
  const [phase, setPhase] = useState<BreathPhase>("ready");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [cycle, setCycle] = useState(0);
  const circleRef = useRef<HTMLDivElement>(null);
  const orbitRef = useRef<HTMLSpanElement>(null);
  const ringRefs = useRef<Array<SVGCircleElement | null>>([]);
  const statusRef = useRef<ExerciseStatus>("idle");
  const elapsedRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);
  const phaseRef = useRef<BreathPhase>("ready");
  const countdownRef = useRef<number | null>(null);
  const cycleRef = useRef(0);

  const applySnapshot = useCallback((elapsedMs: number) => {
    const snapshot = snapshotAt(elapsedMs);
    if (phaseRef.current !== snapshot.phase) {
      phaseRef.current = snapshot.phase;
      setPhase(snapshot.phase);
    }
    if (countdownRef.current !== snapshot.countdown) {
      countdownRef.current = snapshot.countdown;
      setCountdown(snapshot.countdown);
    }
    if (cycleRef.current !== snapshot.cycle) {
      cycleRef.current = snapshot.cycle;
      setCycle(snapshot.cycle);
    }
    if (circleRef.current) {
      circleRef.current.style.transform = `scale(${snapshot.scale.toFixed(4)})`;
    }
    if (orbitRef.current) {
      orbitRef.current.style.transform = `rotate(${Math.min(BREATH_MS, elapsedMs % CYCLE_MS) / BREATH_MS * 360 + 5}deg)`;
    }
    ringProgressAt(elapsedMs).forEach((progress, index) => {
      const ring=ringRefs.current[index];
      ring?.setAttribute("stroke-dashoffset", String(segmentLength(index) * (1 - progress)));
      ring?.setAttribute("opacity",String(ringOpacityAt(elapsedMs)));
    });
    return snapshot;
  }, []);

  const startTicker = useCallback((elapsedMs: number) => {
    const startedAt = performance.now() - elapsedMs;
    startedAtRef.current = startedAt;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startedAt);
      elapsedRef.current = elapsed;
      applySnapshot(elapsed);
      frameRef.current = window.requestAnimationFrame(tick);
    };

    frameRef.current = window.requestAnimationFrame(tick);
  }, [applySnapshot]);

  const startExercise = useCallback(() => {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    elapsedRef.current = 0;
    statusRef.current = "running";
    setStatus("running");
    applySnapshot(0);
    startTicker(0);
  }, [applySnapshot, startTicker]);

  const togglePause = useCallback(() => {
    if (statusRef.current === "running") {
      const startedAt = startedAtRef.current ?? performance.now();
      const elapsed = Math.max(0, performance.now() - startedAt);
      elapsedRef.current = elapsed;
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      applySnapshot(elapsed);
      statusRef.current = "paused";
      setStatus("paused");
      return;
    }

    if (statusRef.current === "paused") {
      statusRef.current = "running";
      setStatus("running");
      startTicker(elapsedRef.current);
    }
  }, [applySnapshot, startTicker]);

  const stopExercise = useCallback(() => {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = null; startedAtRef.current = null; elapsedRef.current = 0;
    statusRef.current = "idle"; phaseRef.current = "ready"; countdownRef.current = null; cycleRef.current = 0;
    setStatus("idle"); setPhase("ready"); setCountdown(null); setCycle(0);
    if (circleRef.current) circleRef.current.style.transform = `scale(${MIN_SCALE})`;
    if (orbitRef.current) orbitRef.current.style.transform = "rotate(5deg)";
    ringRefs.current.forEach((ring, index) => {ring?.setAttribute("stroke-dashoffset", String(segmentLength(index)));ring?.setAttribute("opacity","1");});
  }, []);

  useEffect(() => () => {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
  }, []);

  const instruction = phase === "ready" ? "START" : phase.toUpperCase();

  return (
    <section className="relax-exercise-surface relative isolate mx-auto flex min-h-[calc(100dvh-150px)] w-full max-w-5xl flex-col items-center justify-center overflow-hidden rounded-3xl border border-sky-100/10 px-4 py-7 text-center sm:px-8 sm:py-10">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-24 -top-20 size-72 rounded-full bg-sky-300/10 blur-3xl" />
        <div className="absolute -right-24 top-1/3 size-80 rounded-full bg-violet-300/10 blur-3xl" />
        <div className="absolute -bottom-36 left-1/4 size-80 rounded-full bg-emerald-200/10 blur-3xl" />
      </div>

      <header className="relative z-10 max-w-xl">
        <div className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl border border-sky-200/20 bg-sky-200/10 text-sky-100">
          <Wind className="size-5" strokeWidth={1.7} />
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">Mind Reset</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-200/70 sm:text-base">
          Breathe in as the circle grows, hold gently while it stays large, and breathe out as it shrinks. Follow the rhythm to relax, refocus and reset your mind.
        </p>
      </header>

      <div className="relative z-10 mt-5 flex w-full flex-1 flex-col items-center justify-center sm:mt-8">
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {status === "idle" ? "Ready. Inhale for 4 seconds, hold for 4 seconds, and exhale for 6 seconds." : `${phase}, ${countdown} seconds remaining. Cycle ${cycle}. ${status === "paused" ? "Exercise paused." : "Exercise running."}`}
        </p>
        <button type="button" className="relax-breath-orbit relative focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-200"
          aria-label={status === "idle" ? "Start breathing exercise" : status === "paused" ? "Resume breathing exercise" : "Pause breathing exercise"}
          onClick={status === "idle" ? startExercise : togglePause}>
          <span ref={circleRef} className="relax-breath-circle" aria-hidden="true" />
          <span ref={orbitRef} className="pointer-events-none absolute inset-0 rounded-full" style={{transform:"rotate(5deg)"}} aria-hidden="true">
            <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full shadow-[0_0_9px_2px_currentColor] sm:size-2.5" style={{backgroundColor: phases.find(p=>p.name.toLowerCase()===phase)?.color || phases[0].color, color: phases.find(p=>p.name.toLowerCase()===phase)?.color || phases[0].color}}/>
          </span>
          <svg className="pointer-events-none absolute inset-0 size-full" style={{transform:"rotate(-85deg)"}} viewBox="0 0 100 100" aria-hidden="true">
            {phases.map((p,index) => {
              const start=phases.slice(0,index).reduce((sum,phase)=>sum+phase.duration,0)/BREATH_MS*360;
              return <g key={p.name} transform={`rotate(${start} 50 50)`}>
                <circle cx="50" cy="50" r="48.8" pathLength="100" fill="none" stroke={p.color} strokeOpacity=".22" strokeWidth="1.5" strokeDasharray={`${segmentLength(index)} 100`}/>
                <circle ref={el=>{ringRefs.current[index]=el;}} cx="50" cy="50" r="48.8" pathLength="100" fill="none" stroke={p.color} strokeWidth="1.5" strokeLinecap="round" strokeDasharray={`${segmentLength(index)} 100`} strokeDashoffset={segmentLength(index)}/>
              </g>;
            })}
          </svg>
            <span className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center text-slate-950" aria-hidden="true">
              <span className="text-sm font-bold tracking-[0.12em] sm:text-base">
                {instruction}
              </span>
              {countdown !== null && <span className="mt-1 text-5xl font-bold tabular-nums leading-none sm:text-6xl">
                {countdown}
              </span>}
              <span className="mt-2 text-xs font-semibold sm:text-sm">
                {status === "paused" ? "Tap to resume" : status === "running" ? "Tap to pause" : "Tap to begin"}
              </span>
            </span>
        </button>

        {status !== "idle" && <button type="button" onClick={stopExercise} className="mt-4 rounded-md border border-sky-100/30 bg-sky-100/10 px-5 py-2 text-sm font-semibold text-slate-50 hover:bg-sky-100/20">Stop</button>}
      </div>
    </section>
  );
}
