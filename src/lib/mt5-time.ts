/** MT5 raw server timestamps retain their original value in storage. */
export function mt5UtcTime(raw: string | null, brokerOffset = 0): string | null {
  if (!raw) return null;
  const stamp=Date.parse(raw);
  if (!Number.isFinite(stamp)) return null;
  const offset=Number.isFinite(brokerOffset)&&Math.abs(brokerOffset)<=14*3600?brokerOffset:0;
  return new Date(stamp-offset*1000).toISOString();
}
