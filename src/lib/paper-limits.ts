import type { PaperLedger, PaperFill } from "./paper-ledger.ts";

export type PaperLimits = { maxExposurePercent: number; maxLossPercent: number };
export const defaultPaperLimits: PaperLimits = { maxExposurePercent: 25, maxLossPercent: 5 };
export function validatePaperLimits(limits: PaperLimits) {
  if (![limits.maxExposurePercent,limits.maxLossPercent].every(n => Number.isFinite(n) && n > 0 && n <= 100)) throw Error("Limits must be between 0 and 100 percent.");
}
export function checkPaperLimits(ledger: PaperLedger, fill: PaperFill, initialCapital: number, limits: PaperLimits) {
  validatePaperLimits(limits);
  if (!Number.isFinite(initialCapital) || initialCapital <= 0) throw Error("Invalid initial capital.");
  if (fill.side === "Sell") return;
  const equity = ledger.cash + ledger.units*fill.price;
  if (equity <= initialCapital*(1-limits.maxLossPercent/100)) throw Error("Maximum virtual loss limit reached. New buys are paused.");
  if ((ledger.units+fill.quantity)*fill.price > equity*limits.maxExposurePercent/100) throw Error("Buy exceeds the virtual exposure limit.");
}
