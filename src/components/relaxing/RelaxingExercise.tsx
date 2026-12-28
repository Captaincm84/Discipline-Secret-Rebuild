import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Pause, Play, RotateCcw, Wind } from "lucide-react";

const INHALE_MS = 4_000;
const HOLD_MS = 4_000;
const EXHALE_MS = 5_000;
const CYCLE_MS = INHALE_MS + HOLD_MS + EXHALE_MS;
const MIN_SCALE = 0.62;
const MAX_SCALE = 1;

type BreathPhase = "ready" | "inhale" | "hold" | "exhale";
type ExerciseStatus = "idle" | "running" | "paused";

type BreathSnapshot = {
  phase: Exclude<BreathPhase, "ready">;
  countdown: number;
  cycle: number;
  scale: number;
};

function snapshotAt(elapsedMs: number): BreathSnapshot {
  const elapsed = Math.max(0, elapsedMs);
  const cycle = Math.floor(elapsed / CYCLE_MS) + 1;
  const position = elapsed % CYCLE_MS;

  let phase: BreathSnapshot["phase"];
  let phaseDuration: number;
  let phaseElapsed: number;

  if (position < INHALE_MS) {
    phase = "inhale";
    phaseDuration = INHALE_MS;
    phaseElapsed = position;
  } else if (position < INHALE_MS + HOLD_MS) {
    phase = "hold";
    phaseDuration = HOLD_MS;
    phaseElapsed = position - INHALE_MS;
  } else {
    phase = "exhale";
    phaseDuration = EXHALE_MS;
    phaseElapsed = position - INHALE_MS - HOLD_MS;
  }

  const progress = Math.min(1, Math.max(0, phaseElapsed / phaseDuration));
  const scale = phase === "inhale"
    ? MIN_SCALE + (MAX_SCALE - MIN_SCALE) * progress
    : phase === "hold"
      ? MAX_SCALE
      : MAX_SCALE - (MAX_SCALE - MIN_SCALE) * progress;

  return {
    phase,
    countdown: Math.max(1, Math.ceil((phaseDuration - phaseElapsed) / 1_000)),
    cycle,
    scale,
  };
}

export function RelaxingExercise({ onExit }: { onExit: () => void }) {
  const [status, setStatus] = useState<ExerciseStatus>("idle");
  const [phase, setPhase] = useState<BreathPhase>("ready");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [cycle, setCycle] = useState(0);
  const circleRef = useRef<HTMLDivElement>(null);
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

  const exitExercise = useCallback(() => {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    statusRef.current = "idle";
    onExit();
  }, [onExit]);

  useEffect(() => () => {
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
  }, []);

  const instruction = phase === "ready" ? "READY" : phase.toUpperCase();
  const buttonClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 disabled:cursor-not-allowed disabled:opacity-45";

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
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-100/70">A moment to reset</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">Relaxing Exercise</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-200/70 sm:text-base">
          Follow the circle at an easy pace. The breathing cycle repeats until you exit.
        </p>
      </header>

      <div className="relative z-10 mt-5 flex w-full flex-1 flex-col items-center justify-center sm:mt-8">
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {status === "idle" ? "Ready. Inhale for 4 seconds, hold for 4 seconds, and exhale for 5 seconds." : `${phase}, ${countdown} seconds remaining. Cycle ${cycle}. ${status === "paused" ? "Exercise paused." : "Exercise running."}`}
        </p>
        <div className="relax-breath-orbit" aria-hidden="true">
          <div ref={circleRef} className="relax-breath-circle">
            <div className="relative z-10 flex h-full flex-col items-center justify-center px-4">
              <span className="text-[0.7rem] font-bold uppercase tracking-[0.28em] text-slate-50/75 sm:text-xs">
                {instruction}
              </span>
              <span className="mt-1 text-5xl font-semibold tabular-nums leading-none text-white sm:text-6xl">
                {countdown ?? "·"}
              </span>
              <span className="mt-2 text-[0.65rem] uppercase tracking-[0.2em] text-slate-50/60">
                {status === "paused" ? "Paused" : status === "running" ? "Seconds" : "Ready when you are"}
              </span>
            </div>
          </div>
        </div>

        <p className="mt-4 text-sm font-medium text-slate-100/75" aria-live="polite">
          {status === "idle" ? "Inhale 4 seconds · Hold 4 seconds · Exhale 5 seconds" : status === "paused" ? `Paused during ${phase} · Cycle ${cycle}` : `Cycle ${cycle} · ${phase}`}
        </p>

        <div className="mt-6 flex w-full max-w-2xl flex-wrap items-center justify-center gap-2.5 sm:mt-8 sm:gap-3">
          <button type="button" onClick={startExercise} disabled={status !== "idle"} className={`${buttonClass} bg-sky-200 text-slate-950 hover:bg-sky-100`}>
            <Play className="size-4" fill="currentColor" />Start Exercise
          </button>
          <button type="button" onClick={togglePause} disabled={status === "idle"} className={`${buttonClass} border border-white/15 bg-white/10 text-slate-50 hover:bg-white/15`}>
            {status === "paused" ? <Play className="size-4" fill="currentColor" /> : <Pause className="size-4" fill="currentColor" />}
            {status === "paused" ? "Resume" : "Pause"}
          </button>
          <button type="button" onClick={startExercise} disabled={status === "idle"} className={`${buttonClass} border border-white/15 bg-white/5 text-slate-100 hover:bg-white/10`}>
            <RotateCcw className="size-4" />Restart
          </button>
          <button type="button" onClick={exitExercise} className={`${buttonClass} border border-white/10 text-slate-200/75 hover:bg-white/10 hover:text-white`}>
            <ArrowLeft className="size-4" />Exit Exercise
          </button>
        </div>
      </div>
    </section>
  );
}
