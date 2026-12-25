import type { PaperFill } from "./paper-ledger.ts";

export function paperJournalCsv(symbol: string, fills: PaperFill[]): string {
  const cell = (v: string | number) => `"${String(v).replace(/"/g,'""')}"`;
  return ["symbol,time,side,quantity,price,fee_quote", ...fills.map(f => [symbol,f.time,f.side,f.quantity,f.price,f.fee || 0].map(cell).join(","))].join("\n");
}
