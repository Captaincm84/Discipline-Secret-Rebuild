import { useMemo, useState } from "react";
import { findStructureBreaks } from "@/lib/structure-breaks";
import { decisionPreview, type PreviewInputs } from "@/lib/decision-preview";
import type { Candle } from "@/lib/market-scanner";
import { explainEmaSignal } from "@/lib/strategy-rules";

export function DecisionPanel({ symbol, candles }: { symbol: string; candles: Candle[] }) {
  const breaks = useMemo(()=>findStructureBreaks(candles).slice(-5).reverse(),[candles]);
  const [fast,setFast] = useState("10"), [slow,setSlow] = useState("20");
  const [news,setNews] = useState<PreviewInputs["news"]>("Unknown");
  const [risk,setRisk] = useState("0.5"), [maxRisk,setMaxRisk] = useState("1");
  let preview: ReturnType<typeof decisionPreview> | null = null, error="";
  let explanation: ReturnType<typeof explainEmaSignal> | null = null;
  try { const rules={fast:Number(fast),slow:Number(slow)}; explanation=explainEmaSignal(candles,rules); preview=decisionPreview(symbol,candles,rules,{news,riskPercent:Number(risk),maxRiskPercent:Number(maxRisk)}); }
  catch(e) { error=e instanceof Error ? e.message : "Invalid rules."; }
  const input="w-full rounded-md border border-border bg-background px-3 py-2";
  return <div className="grid gap-4">
    <section className="rounded-xl border border-border bg-card p-4 space-y-2">
      <h2 className="font-semibold">Market Structure Breaks · {symbol}</h2>
      <p className="text-xs text-muted-foreground">BOS follows the prior swing trend. CHoCH breaks against it. Only previously confirmed pivots are used.</p>
      {breaks.length ? breaks.map(b=><p key={`${b.time}-${b.direction}`} className="border-t border-border pt-2 text-sm">{b.kind} · {b.direction} · {b.level.toLocaleString(undefined,{maximumFractionDigits:6})} · {new Date(b.time).toLocaleString()}</p>) : <p className="text-sm text-muted-foreground">No confirmed breaks found.</p>}
    </section>
    <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Strategy Signal Explanation</h2>
      <p className="text-sm text-muted-foreground">EMA crossover preview using the selected symbol’s closed candles.</p>
      <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Fast EMA<input className={input} type="number" value={fast} onChange={e=>setFast(e.target.value)}/></label><label className="text-sm">Slow EMA<input className={input} type="number" value={slow} onChange={e=>setSlow(e.target.value)}/></label></div>
      {error && <p role="alert" className="text-sm text-loss">{error}</p>}
      {preview && <p className="text-sm">Latest signal · {preview.modules[2].detail}</p>}
      {explanation && <p className="text-sm text-muted-foreground">Fast EMA {explanation.fastEma.toLocaleString(undefined,{maximumFractionDigits:6})} · Slow EMA {explanation.slowEma.toLocaleString(undefined,{maximumFractionDigits:6})} · {explanation.reason}</p>}
    </section>
    <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <h2 className="font-semibold">Agent Decision Preview</h2>
      <p className="text-sm text-muted-foreground">Five rule-based reviews combine into a paper-only preview. News and risk inputs are entered manually.</p>
      <div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">News review<select className={input} value={news} onChange={e=>setNews(e.target.value as PreviewInputs["news"])}><option>Unknown</option><option>Clear</option><option>High impact</option></select></label>
        <label className="text-sm">Proposed risk %<input className={input} type="number" step="any" value={risk} onChange={e=>setRisk(e.target.value)}/></label>
        <label className="text-sm">Maximum risk %<input className={input} type="number" step="any" value={maxRisk} onChange={e=>setMaxRisk(e.target.value)}/></label></div>
      {preview?.modules.map(m=><div key={m.name} className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-sm"><span>{m.name} · {m.detail}</span><span className={m.pass ? "text-profit" : "text-muted-foreground"}>{m.pass ? "Pass" : "Wait"}</span></div>)}
      {preview && <p className="font-semibold text-sm">Preview · {preview.decision}</p>}
      <p className="text-xs text-muted-foreground">Requires score ≥ 70, uptrend, a fresh EMA entry signal, clear news and risk within the entered limit. No orders are placed.</p>
    </section>
  </div>;
}
