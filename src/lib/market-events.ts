export type MarketEvent = { id: string; title: string; time: string; impact: "Low" | "Medium" | "High"; kind: "News" | "Calendar" };
export function eventRisk(events: MarketEvent[], at: number, bufferMinutes = 30): MarketEvent[] {
  if (!Number.isFinite(at) || !Number.isFinite(bufferMinutes) || bufferMinutes < 0) throw Error("Invalid event window.");
  return events.filter(e => e.impact === "High" && Math.abs(Date.parse(e.time)-at) <= bufferMinutes*60000).sort((a,b) => Date.parse(a.time)-Date.parse(b.time));
}

export function mergeMarketEvents(existing: MarketEvent[], incoming: MarketEvent[]) {
  const seen=new Set(existing.map(e=>`${e.title.toLowerCase()}|${e.time}|${e.kind}`));
  const merged=[...existing];
  for (const event of incoming) {
    const key=`${event.title.toLowerCase()}|${event.time}|${event.kind}`;
    if (!seen.has(key)) { seen.add(key); merged.push(event); }
  }
  if (merged.length>500) throw Error("Calendar limit is 500 events. Remove older entries first.");
  return merged.sort((a,b)=>Date.parse(a.time)-Date.parse(b.time));
}
