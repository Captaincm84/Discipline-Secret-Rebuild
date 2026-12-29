export const INHALE_MS = 4000;
export const HOLD_MS = 4000;
export const EXHALE_MS = 6000;
export const BREATH_MS = INHALE_MS + HOLD_MS + EXHALE_MS;
export const REST_MS = 1000;
export const CYCLE_MS = BREATH_MS + REST_MS;
export const MIN_SCALE = .62;
export type BreathPhase = "ready" | "inhale" | "hold" | "exhale" | "rest";
export type BreathSnapshot = { phase: Exclude<BreathPhase, "ready">; countdown: number; cycle: number; scale: number };
export function ringProgressAt(elapsedMs: number): number[] {
  const position = Math.max(0, elapsedMs) % CYCLE_MS;
  return [0, INHALE_MS, INHALE_MS + HOLD_MS].map((start, index) =>
    Math.min(1, Math.max(0, (position - start) / [INHALE_MS, HOLD_MS, EXHALE_MS][index])));
}
export function ringOpacityAt(elapsedMs:number):number {
 const position=Math.max(0,elapsedMs)%CYCLE_MS;
 if(position<BREATH_MS)return 1;
 const progress=(position-BREATH_MS)/REST_MS;
 return (1+Math.cos(Math.PI*Math.min(1,progress)))/2;
}
export function snapshotAt(elapsedMs: number): BreathSnapshot {
  const elapsed = Math.max(0, elapsedMs), cycle = Math.floor(elapsed / CYCLE_MS) + 1, position = elapsed % CYCLE_MS;
  if (position >= BREATH_MS) return { phase: "rest", countdown: 1, cycle, scale: MIN_SCALE };
  const phase = position < INHALE_MS ? "inhale" : position < INHALE_MS + HOLD_MS ? "hold" : "exhale";
  const duration = phase === "inhale" ? INHALE_MS : phase === "hold" ? HOLD_MS : EXHALE_MS;
  const phaseElapsed = position - (phase === "inhale" ? 0 : phase === "hold" ? INHALE_MS : INHALE_MS + HOLD_MS);
  const progress = (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, phaseElapsed / duration)))) / 2;
  const scale = phase === "inhale" ? MIN_SCALE + (1 - MIN_SCALE) * progress : phase === "hold" ? 1 : 1 - (1 - MIN_SCALE) * progress;
  return { phase, countdown: Math.max(1, Math.ceil((duration - phaseElapsed) / 1000)), cycle, scale };
}
