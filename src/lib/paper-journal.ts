import type { PaperFill } from "./paper-ledger.ts";

export function paperJournalCsv(symbol: string, fills: PaperFill[]): string {
  const cell = (v: string | number) => `"${String(v).replace(/"/g,'""')}"`;
  return ["symbol,time,side,quantity,price", ...fills.map(f => [symbol,f.time,f.side,f.quantity,f.price].map(cell).join(","))].join("\n");
}
