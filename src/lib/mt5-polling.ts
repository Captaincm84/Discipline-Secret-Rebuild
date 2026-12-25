/** One timer, one in-flight job; stop prevents future callbacks. */
export function startSerialPolling(job: () => Promise<void>, intervalMs: number,
  schedule = (callback: () => void, ms: number) => globalThis.setInterval(callback, ms),
  cancel = (timer: ReturnType<typeof setInterval>) => globalThis.clearInterval(timer)) {
  let stopped = false;
  let busy = false;
  const tick = async () => {
    if (stopped || busy) return;
    busy = true;
    try { await job(); } finally { busy = false; }
  };
  const run = () => { void tick().catch(() => undefined); };
  const timer = schedule(run, intervalMs);
  run();
  return () => { stopped = true; cancel(timer); };
}
