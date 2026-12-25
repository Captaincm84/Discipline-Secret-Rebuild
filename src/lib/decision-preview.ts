import { analyzeChart } from "./chart-analysis.ts";
import { scanCandles, type Candle } from "./market-scanner.ts";
import { emaCrossoverSignals, type StrategyRules } from "./strategy-rules.ts";

export type PreviewInputs = { news: "Unknown" | "Clear" | "High impact"; riskPercent: number; maxRiskPercent: number; portfolio?: { pass: boolean; detail: string } };
export function decisionPreview(symbol: string, candles: Candle[], rules: StrategyRules, inputs: PreviewInputs) {
  const scan = scanCandles(symbol,candles), chart = analyzeChart(candles);
  const signals = emaCrossoverSignals(candles,rules), signal = signals.at(-1) || "Hold";
  const percentValid = Number.isFinite(inputs.riskPercent) && Number.isFinite(inputs.maxRiskPercent) && inputs.riskPercent > 0 && inputs.maxRiskPercent > 0 && inputs.maxRiskPercent <= 100 && inputs.riskPercent <= inputs.maxRiskPercent;
  const riskValid = percentValid && (inputs.portfolio?.pass ?? true);
  const modules = [
    {name:"Market scanner", detail:scan ? `Score ${scan.score}/100` : "Insufficient data", pass:!!scan && scan.score >= 70},
    {name:"Technical analysis", detail:chart.trend, pass:chart.trend === "Uptrend"},
    {name:"Strategy rules", detail:signal, pass:signal === "Enter long"},
    {name:"News review", detail:inputs.news, pass:inputs.news === "Clear"},
    {name:"Risk review", detail:!percentValid ? "Outside entered risk limit" : inputs.portfolio?.detail || "Within entered limit", pass:riskValid},
  ];
  return {modules, decision:modules.every(m=>m.pass) ? "Review long setup" : "No trade / wait"};
}
