import { useEffect, useMemo, useState } from "react";
import { findStructureBreaks } from "@/lib/structure-breaks";
import { decisionPreview, type PreviewInputs } from "@/lib/decision-preview";
import type { Candle } from "@/lib/market-scanner";
import { explainEmaSignal } from "@/lib/strategy-rules";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { createPaperLedger } from "@/lib/paper-ledger";
import { defaultPaperLimits } from "@/lib/paper-limits";
import { previewPaperBuy } from "@/lib/portfolio-preview";
import { decisionJournalCsv, type DecisionRecord } from "@/lib/decision-journal";
import { checkPortfolioBuy, defaultPortfolioLimits } from "@/lib/portfolio-limits";
import { eventRisk } from "@/lib/market-events";
import { marketReview, plannedPaperRisk, reviewedNews } from "@/lib/review-context";
import { candleFreshness } from "@/lib/data-freshness";
import { ForwardEvaluationPanel } from "./ForwardEvaluationPanel";

export function DecisionPanel({ symbol, candles }: { symbol: string; candles: Candle[] }) {
  const breaks = useMemo(()=>findStructureBreaks(candles).slice(-5).reverse(),[candles]);
  const [fast,setFast] = useState("10"), [slow,setSlow] = useState("20");
  const [news,setNews] = useState<PreviewInputs["news"]>("Unknown");
  const [newsReviewedAt,setNewsReviewedAt]=useState<number|null>(null);
  const [headline,setHeadline]=useState<{title:string;url:string;publishedAt:string}|null>(null);
  const [newsFeedStatus,setNewsFeedStatus]=useState("Checking official headlines");
  const [stop,setStop]=useState(String((candles.at(-1)?.close || 0)*0.99));
  const [risk,setRisk] = useState("0.5"), [maxRisk,setMaxRisk] = useState("1");
  const [quantity,setQuantity] = useState("0.001"), [journalMessage,setJournalMessage] = useState("");
  const [fee,setFee]=useState("0"), [spread,setSpread]=useState("0"), [slippage,setSlippage]=useState("0"), [gap,setGap]=useState("0");
  const {data:workspace,update} = useAccountWorkspace();
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60000);return ()=>window.clearInterval(timer);},[]);
  useEffect(()=>{
    const controller=new AbortController(); let running=false;
    const load=async()=>{
      if (running || document.hidden) return;
      running=true;
      try {
        const response=await fetch("/api/market-news",{signal:controller.signal});
        if (!response.ok) throw Error("Feed unavailable");
        const data=await response.json();
        if (!controller.signal.aborted) {
          setHeadline(Array.isArray(data.items)?data.items[0] || null:null);
          setNewsFeedStatus("Fed headlines checked "+new Date(data.checkedAt).toLocaleString());
        }
      } catch { if (!controller.signal.aborted) {setHeadline(null);setNewsFeedStatus("Official headline feed unavailable");} }
      finally {running=false;}
    };
    void load(); const timer=window.setInterval(()=>void load(),900000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[]);
  const nearbyEvents=eventRisk(workspace.marketEvents || [],now);
  const effectiveNews=nearbyEvents.length ? "High impact" : reviewedNews(news,newsReviewedAt,now);
  const portfolio = previewPaperBuy(workspace.paperLedgers?.[symbol] || createPaperLedger(10000),candles.at(-1)!,Number(quantity),workspace.paperLimits || defaultPaperLimits);
  if (portfolio.pass) {
    try { const last=candles.at(-1)!; checkPortfolioBuy(symbol,{side:"Buy",quantity:Number(quantity),price:last.close,time:last.time},workspace.paperLedgers || {},workspace.portfolioLimits || defaultPortfolioLimits); }
    catch(e) { portfolio.pass=false; portfolio.detail=e instanceof Error ? e.message : "Portfolio limit blocked this preview."; }
  }
  const records = (workspace.decisionRecords || []).filter(r=>r.symbol===symbol);
  const market=marketReview(candles,now);
  const riskCosts={feeBps:Number(fee),spreadBps:Number(spread),slippageBps:Number(slippage),gapBps:Number(gap)};
  const plannedRisk=plannedPaperRisk(candles.at(-1)?.close || 0,Number(stop),Number(quantity),portfolio.equity,Number(risk),Number(maxRisk),riskCosts);
  const rules={fast:Number(fast),slow:Number(slow)};
  const inputs: PreviewInputs = {news:effectiveNews,riskPercent:Number(risk),maxRiskPercent:Number(maxRisk),riskCosts,stopPrice:Number(stop),portfolio:{pass:portfolio.pass,detail:portfolio.detail},
    market,plannedRisk,newsDetail:nearbyEvents.length?"Saved high-impact event in the current window":effectiveNews==="Clear"?"Manually reviewed within 30 minutes":effectiveNews};
  let preview: ReturnType<typeof decisionPreview> | null = null, error="";
  let explanation: ReturnType<typeof explainEmaSignal> | null = null;
  try { explanation=explainEmaSignal(candles,rules); preview=decisionPreview(symbol,candles,rules,inputs); }
  catch(e) { error=e instanceof Error ? e.message : "Invalid rules."; }
  function saveDecision() {
    if (!preview) return;
    if ((workspace.decisionRecords || []).length >= 200) { setJournalMessage("Journal limit reached. Export and remove older entries first."); return; }
    const record: DecisionRecord = {id:crypto.randomUUID(),symbol,savedAt:new Date().toISOString(),candleTime:candles.at(-1)!.time,decision:preview.decision,reviews:preview.modules,inputs,rules,quantity:Number(quantity),
      referencePrice:candles.at(-1)!.close,intervalMs:candleFreshness(candles,now).intervalMs};
    update({decisionRecords:[...(workspace.decisionRecords || []),record]}); setJournalMessage("Decision saved to workspace.");
  }
  function exportDecisions() {
    const url=URL.createObjectURL(new Blob([decisionJournalCsv(records)],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a"); link.href=url; link.download=`decisions-${symbol}.csv`; link.click(); window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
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
      <p className="text-sm text-muted-foreground">Five rule-based reviews combine into a paper-only preview. Candle quality, planned stop risk and portfolio limits are checked separately.</p>
      <p className="text-xs text-muted-foreground">{newsFeedStatus}{headline && <> · <a className="underline" href={headline.url} target="_blank" rel="noreferrer">{headline.title}</a> · {new Date(headline.publishedAt).toLocaleDateString()}</>}</p>
      {nearbyEvents.length>0 && <p className="text-sm text-loss">Saved high-impact events within ±30 minutes: {nearbyEvents.map(e=>e.title).join(", ")}. News review is set to High impact.</p>}
      <div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">News review<select className={input} value={news} onChange={e=>{setNews(e.target.value as PreviewInputs["news"]);setNewsReviewedAt(null);}}><option>Unknown</option><option>Clear</option><option>High impact</option></select></label>
        <label className="text-sm">Proposed risk %<input className={input} type="number" step="any" value={risk} onChange={e=>setRisk(e.target.value)}/></label>
        <label className="text-sm">Maximum risk %<input className={input} type="number" step="any" value={maxRisk} onChange={e=>setMaxRisk(e.target.value)}/></label></div>
      {news==="Clear" && <button className="rounded-md border border-border px-3 py-2 text-sm" onClick={()=>{setNewsReviewedAt(Date.now());setNow(Date.now());}}>Confirm manual news review</button>}
      <p className="text-xs text-muted-foreground">A clear review expires after 30 minutes. Official headlines alone cannot establish that all news is clear.</p>
      <div className="grid gap-2 sm:grid-cols-2"><label className="block text-sm">Proposed paper units<input className={input} type="number" min="0" step="any" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
        <label className="block text-sm">Planned long stop price<input className={input} type="number" min="0" step="any" value={stop} onChange={e=>setStop(e.target.value)}/></label></div>
      <div className="grid gap-2 sm:grid-cols-4">
        {([["Fee per side",fee,setFee],["Full spread",spread,setSpread],["Slippage per side",slippage,setSlippage],["Adverse stop gap",gap,setGap]] as const).map(([label,value,set])=>
          <label key={label} className="block text-sm">{label} (bps)<input className={input} type="number" min="0" max="999" step="any" value={value} onChange={e=>set(e.target.value)}/></label>)}
      </div>
      <p className="text-xs text-muted-foreground">Estimated stop risk {plannedRisk.percent===null?"Unknown":plannedRisk.percent.toFixed(3)+"%"} of symbol paper equity · {plannedRisk.detail}. Costs default to zero. Gap is a stress assumption and actual losses can be larger.</p>
      <p className="text-xs text-muted-foreground">Symbol paper equity {portfolio.equity.toFixed(2)} · Current exposure {portfolio.exposure.toFixed(1)}% · {portfolio.detail}</p>
      {preview?.modules.map(m=><div key={m.name} className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-sm"><span>{m.name} · {m.detail}</span><span className={m.pass ? "text-profit" : "text-muted-foreground"}>{m.pass ? "Pass" : "Wait"}</span></div>)}
      {preview && <p className="font-semibold text-sm">Preview · {preview.decision}</p>}
      <p className="text-xs text-muted-foreground">Requires fresh consistent candles, score ≥ 70, uptrend, EMA entry, confirmed manual news review and paper limits. No orders are placed.</p>
      <button disabled={!preview} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" onClick={saveDecision}>Save decision snapshot</button>
    </section>
    <section className="rounded-xl border border-border bg-card p-4 space-y-2">
      <h2 className="font-semibold">Decision Journal · {symbol}</h2>
      <button className="rounded-md border border-border px-3 py-2 text-sm" onClick={exportDecisions}>Export CSV</button>
      {journalMessage && <p role="status" className="text-sm">{journalMessage}</p>}
      {!records.length && <p className="text-sm text-muted-foreground">No saved snapshots for this symbol.</p>}
      {[...records].reverse().slice(0,20).map(r=><div key={r.id} className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-sm"><span>{new Date(r.savedAt).toLocaleString()} · {r.decision}</span><button onClick={()=>{if(window.confirm("Remove this saved decision and its forward evaluations?")) {
        const evaluations=Object.fromEntries(Object.entries(workspace.forwardEvaluations || {}).filter(([,v])=>v.decisionId!==r.id));
        update({decisionRecords:(workspace.decisionRecords || []).filter(x=>x.id!==r.id),forwardEvaluations:evaluations});
      }}} className="text-muted-foreground">Remove</button></div>)}
    </section>
    <ForwardEvaluationPanel symbol={symbol} candles={candles}/>
  </div>;
}
