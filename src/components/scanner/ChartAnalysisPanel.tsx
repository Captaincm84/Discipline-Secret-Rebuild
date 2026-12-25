import { useMemo } from "react";
import { analyzeChart } from "@/lib/chart-analysis";
import { checkBreakoutSetup } from "@/lib/chart-setups";
import { findChartPatterns } from "@/lib/chart-patterns";
import { findStructureBreaks } from "@/lib/structure-breaks";
import type { Candle } from "@/lib/market-scanner";

const price = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 5 });

export function ChartAnalysisPanel({ symbol, candles }: { symbol: string; candles: Candle[] }) {
  const analysis = useMemo(() => analyzeChart(candles), [candles]);
  const setup = useMemo(() => checkBreakoutSetup(candles), [candles]);
  const patterns = useMemo(() => findChartPatterns(candles), [candles]);
  const lastBreak = useMemo(() => findStructureBreaks(candles).at(-1), [candles]);
  const visible = candles.slice(-40);
  if (!visible.length) return null;
  const min = Math.min(...visible.map(c => c.low)), max = Math.max(...visible.map(c => c.high));
  const padding = (max - min || max * 0.01 || 1) * 0.08;
  const bottom = min - padding, top = max + padding;
  const y = (n: number) => 16 + (top - n) / (top - bottom) * 208;
  const step = 640 / visible.length;
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Chart Analysis · {symbol}</h2><span className="rounded-full border border-border px-3 py-1 text-sm">{analysis.trend}</span></div>
    <svg viewBox="0 0 740 240" className="w-full" role="img" aria-label={`Recent ${symbol} candlestick chart`}>
      {[0,1,2,3,4].map(i => { const p = bottom + (top-bottom)*i/4; return <g key={i}><line x1="0" x2="640" y1={y(p)} y2={y(p)} stroke="currentColor" opacity="0.12"/><text x="648" y={y(p)+4} fontSize="11" fill="currentColor" opacity="0.7">{price(p)}</text></g>; })}
      {visible.map((c,i) => { const x = step*(i+0.5), color = c.close >= c.open ? "#20b887" : "#ef6464"; return <g key={c.time}><line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={color}/><rect x={x-step*0.3} y={Math.min(y(c.open),y(c.close))} width={step*0.6} height={Math.max(1,Math.abs(y(c.open)-y(c.close)))} fill={color}/></g>; })}
      {[...analysis.support.map(p => ({p,color:"#20b887"})), ...analysis.resistance.map(p => ({p,color:"#ef6464"}))].filter(({p}) => p >= bottom && p <= top).map(({p,color},i) => <line key={i} x1="0" x2="640" y1={y(p)} y2={y(p)} stroke={color} strokeDasharray="5 4" opacity="0.75"/>)}
    </svg>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><h3 className="text-sm font-medium text-profit">Support levels</h3><p className="text-sm">{analysis.support.map(price).join(" · ") || "No confirmed levels"}</p></div>
      <div><h3 className="text-sm font-medium text-loss">Resistance levels</h3><p className="text-sm">{analysis.resistance.map(price).join(" · ") || "No confirmed levels"}</p></div>
    </div>
    <p className="text-xs text-muted-foreground">Pivots require two closed candles on either side. Trend uses the last two confirmed highs and lows. Levels are historical observations.</p>
    <div className="border-t border-border pt-3 space-y-2">
      <h3 className="font-medium text-sm">Setup checks</h3>
      <p className="text-sm">{setup.name} · {setup.status} · {setup.direction}{setup.level!==null?" · Level "+price(setup.level):""}</p>
      <p className="text-xs text-muted-foreground">{setup.reason}</p>
      <p className="text-sm">Patterns · {patterns.map(p=>p.name+" ("+p.status+")").join(" · ") || "None detected"}</p>
      <p className="text-sm">Last structure break · {lastBreak?lastBreak.kind+" "+lastBreak.direction+" at "+price(lastBreak.level):"None detected"}</p>
      <p className="text-xs text-muted-foreground">Rule-based observations. These rules have not been validated for profitability.</p>
    </div>
  </section>;
}
