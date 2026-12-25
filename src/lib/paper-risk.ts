export type PaperRiskInput = { capital: number; riskPercent: number; entry: number; stop: number; quoteToAccount: number; unitStep: number };
export function calculatePaperRisk(input: PaperRiskInput) {
  const { capital, riskPercent, entry, stop, quoteToAccount, unitStep } = input;
  if (![capital,riskPercent,entry,stop,quoteToAccount,unitStep].every(n => Number.isFinite(n) && n > 0) || riskPercent > 100 || entry === stop) throw Error("Enter positive values, risk up to 100%, and distinct entry and stop prices.");
  const riskBudget = capital*riskPercent/100, riskPerUnit = Math.abs(entry-stop)*quoteToAccount;
  const units = Math.floor((riskBudget/riskPerUnit)/unitStep)*unitStep;
  return { riskBudget, riskPerUnit, units, estimatedRisk: units*riskPerUnit };
}
