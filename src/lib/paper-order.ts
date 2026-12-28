export type PaperSide = "Buy" | "Sell";
export type EntryKind = "Limit" | "Stop";
export const replayDelay = (speed: 1 | 2 | 3 | 4) => 1300 / speed;
export function entryKind(side: PaperSide, entry: number, mark: number): EntryKind {
  return (side === "Buy" ? entry < mark : entry > mark) ? "Limit" : "Stop";
}
export function entryTriggered(side: PaperSide, kind: EntryKind, entry: number, price: number) {
  return side === "Buy" ? (kind === "Limit" ? price <= entry : price >= entry)
    : (kind === "Limit" ? price >= entry : price <= entry);
}
export function validPaperLevels(side: PaperSide, entry: number, stop: number, target: number) {
  return [entry, stop, target].every(n=>Number.isFinite(n) && n > 0) &&
    (side === "Buy" ? stop < entry && target > entry : stop > entry && target < entry);
}
