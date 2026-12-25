import type { SimulatedTrade } from "./backtest.ts";

export function tradeMetrics(trades: SimulatedTrade[]) {
  const wins=trades.filter(t=>t.pnl>0), losses=trades.filter(t=>t.pnl<0);
  const grossProfit=wins.reduce((s,t)=>s+t.pnl,0), grossLoss=-losses.reduce((s,t)=>s+t.pnl,0);
  return {grossProfit,grossLoss,profitFactor:grossLoss>0 ? grossProfit/grossLoss : null,
    expectancy:trades.length ? (grossProfit-grossLoss)/trades.length : 0,
    averageWin:wins.length ? grossProfit/wins.length : 0,averageLoss:losses.length ? grossLoss/losses.length : 0};
}
