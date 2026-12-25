export type MarketEvent = { id: string; title: string; time: string; impact: "Low" | "Medium" | "High"; kind: "News" | "Calendar" };
export function eventRisk(events: MarketEvent[], at: number, bufferMinutes = 30): MarketEvent[] {
  if (!Number.isFinite(at) || !Number.isFinite(bufferMinutes) || bufferMinutes < 0) throw Error("Invalid event window.");
  return events.filter(e => e.impact === "High" && Math.abs(Date.parse(e.time)-at) <= bufferMinutes*60000).sort((a,b) => Date.parse(a.time)-Date.parse(b.time));
}
