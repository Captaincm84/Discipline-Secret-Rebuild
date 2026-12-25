import { useEffect, useState } from "react";
import { eventRisk, mergeMarketEvents, type MarketEvent } from "@/lib/market-events";
import { validateChronologically } from "@/lib/strategy-validation";
import { applyPaperFill, createPaperLedger } from "@/lib/paper-ledger";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { checkPaperLimits, defaultPaperLimits, validatePaperLimits } from "@/lib/paper-limits";
import { paperJournalCsv } from "@/lib/paper-journal";
import { walkForward, selectWalkForward } from "@/lib/strategy-validation";
import { parseCalendarCsv } from "@/lib/calendar-csv";
import { checkPortfolioBuy, defaultPortfolioLimits } from "@/lib/portfolio-limits";
import { paperPnl } from "@/lib/paper-pnl";
import type { Candle } from "@/lib/market-scanner";
import { withPaperCosts } from "@/lib/paper-costs";
import { PaperCostInputs, initialPaperCostFields, paperCostsFromFields } from "./PaperCostInputs";

const card = "rounded-xl border border-border bg-card p-4 space-y-3";
const input = "w-full rounded-md border border-border bg-background px-3 py-2";
const button = "rounded-md bg-primary px-4 py-2 text-primary-foreground";
export function ResearchModules({ symbol, candles }: { symbol: string; candles: Candle[] }) {
  const { data: workspace, update } = useAccountWorkspace();
  const events=workspace.marketEvents || [];
  const [title,setTitle] = useState("");
  const [time,setTime] = useState("");
  const [impact,setImpact] = useState<MarketEvent["impact"]>("Medium");
  const [kind,setKind] = useState<MarketEvent["kind"]>("Calendar");
  const [eventError,setEventError] = useState("");
  const [icsMessage,setIcsMessage]=useState("");
  const [validation,setValidation] = useState<ReturnType<typeof validateChronologically> | null>(null);
  const [validationError,setValidationError] = useState("");
  const [fast,setFast] = useState("10"), [slow,setSlow] = useState("20");
  const ledger = workspace.paperLedgers?.[symbol] || createPaperLedger(10000);
  const limits = workspace.paperLimits || defaultPaperLimits;
  const [exposure,setExposure] = useState(String(limits.maxExposurePercent));
  const [loss,setLoss] = useState(String(limits.maxLossPercent));
  const [limitMessage,setLimitMessage] = useState("");
  const [confirmReset,setConfirmReset] = useState(false);
  const [folds,setFolds] = useState<ReturnType<typeof walkForward> | null>(null);
  const [selection,setSelection] = useState<ReturnType<typeof selectWalkForward> | null>(null);
  const [quantity,setQuantity] = useState("1");
  const [paperCosts,setPaperCosts]=useState(initialPaperCostFields);
  const [journalSide,setJournalSide]=useState<"All"|"Buy"|"Sell">("All");
  const journalFills=ledger.fills.filter(f=>journalSide==="All" || f.side===journalSide);
  const [paperError,setPaperError] = useState("");
  const [now,setNow] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(timer); }, []);
  const last = candles.at(-1)!;
  const pnl = paperPnl(ledger,last.close);
  const nearby = eventRisk(events,now);
  function addEvent() {
    const timestamp = Date.parse(time);
    if (!title.trim() || !Number.isFinite(timestamp)) { setEventError("Enter a title and valid date/time."); return; }
    try { update({marketEvents:mergeMarketEvents(events,[{id:crypto.randomUUID(),title:title.trim(),time:new Date(timestamp).toISOString(),impact,kind}])}); setTitle(""); setTime(""); setEventError(""); }
    catch(e) { setEventError(e instanceof Error ? e.message : "Could not add event."); }
  }
  function validate() {
    try { setValidation(validateChronologically(candles,{fast:Number(fast),slow:Number(slow),capital:10000,feeBps:10,slippageBps:5})); setValidationError(""); }
    catch(e) { setValidation(null); setValidationError(e instanceof Error ? e.message : "Validation failed."); }
  }
  function fill(side: "Buy" | "Sell") {
    try {
      if (ledger.fills.length >= 1000) throw Error("Journal limit reached. Export and reset the simulation before adding fills.");
      const fill = withPaperCosts({side,quantity:Number(quantity),price:last.close,time:last.time,kind:"Manual",model:"Close"},paperCostsFromFields(paperCosts));
      const next = applyPaperFill(ledger,fill);
      checkPaperLimits(ledger,fill,10000,limits);
      checkPortfolioBuy(symbol,fill,{...workspace.paperLedgers,[symbol]:ledger},workspace.portfolioLimits || defaultPortfolioLimits);
      update({paperLedgers:{...workspace.paperLedgers,[symbol]:next}}); setPaperError("");
    }
    catch(e) { setPaperError(e instanceof Error ? e.message : "Invalid fill."); }
  }
  function saveLimits() {
    try { const next = {maxExposurePercent:Number(exposure),maxLossPercent:Number(loss)}; validatePaperLimits(next); update({paperLimits:next}); setLimitMessage("Limits saved."); }
    catch(e) { setLimitMessage(e instanceof Error ? e.message : "Invalid limits."); }
  }
  function exportJournal() {
    const url = URL.createObjectURL(new Blob([paperJournalCsv(symbol,journalFills)],{type:"text/csv;charset=utf-8"}));
    const link = document.createElement("a"); link.href = url; link.download = `paper-journal-${symbol}.csv`; link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function validateWalkForward() {
    try { setFolds(walkForward(candles,{fast:Number(fast),slow:Number(slow),capital:10000,feeBps:10,slippageBps:5})); setValidationError(""); }
    catch(e) { setFolds(null); setValidationError(e instanceof Error ? e.message : "Validation failed."); }
  }
  function selectParameters() {
    try { setSelection(selectWalkForward(candles,{capital:10000,feeBps:10,slippageBps:5})); setValidationError(""); }
    catch(e) { setSelection(null); setValidationError(e instanceof Error ? e.message : "Selection failed."); }
  }
  return <div className="grid gap-4">
    <section className={card}>
      <h2 className="font-semibold">News & Economic Calendar</h2>
      <p className="text-sm text-muted-foreground">Add events manually or import CSV. Times use your browser’s local time. Events are saved to your workspace.</p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">Title<input className={input} value={title} onChange={e=>setTitle(e.target.value)} /></label>
        <label className="text-sm">Date and time<input className={input} type="datetime-local" value={time} onChange={e=>setTime(e.target.value)}/></label>
        <label className="text-sm">Impact<select className={input} value={impact} onChange={e=>setImpact(e.target.value as MarketEvent["impact"])}>{["Low","Medium","High"].map(v=><option key={v}>{v}</option>)}</select></label>
        <label className="text-sm">Type<select className={input} value={kind} onChange={e=>setKind(e.target.value as MarketEvent["kind"])}><option>Calendar</option><option>News</option></select></label>
      </div>
      <button className={button} onClick={addEvent}>Add event</button>
      <label className="ml-2 rounded-md border border-border px-4 py-2 text-sm cursor-pointer">Import calendar CSV<input className="sr-only" type="file" accept=".csv,text/csv" onChange={async e=>{ const file=e.target.files?.[0]; if (!file) return; try { const imported=parseCalendarCsv(await file.text()).map(x=>({...x,id:crypto.randomUUID()})); update({marketEvents:mergeMarketEvents(events,imported)}); setEventError(""); } catch(err) { setEventError(err instanceof Error ? err.message : "Could not import CSV."); } }}/></label>
      <label className="ml-2 rounded-md border border-border px-4 py-2 text-sm cursor-pointer">Import calendar ICS<input className="sr-only" type="file" accept=".ics,text/calendar" onChange={async e=>{
        const file=e.target.files?.[0]; e.target.value=""; if (!file) return;
        try {
          if (file.size>2_000_000) throw Error("Calendar file must be under 2 MB.");
          const {parseCalendarIcs}=await import("@/lib/calendar-ics");
          const {events:imported,skipped}=parseCalendarIcs(await file.text(),impact);
          const merged=mergeMarketEvents(events,imported.map(x=>({...x,id:crypto.randomUUID()})));
          update({marketEvents:merged}); setEventError(""); setIcsMessage(`Added ${merged.length-events.length} events; ${skipped} unsupported events skipped.`);
        } catch(err) {setIcsMessage("");setEventError(err instanceof Error?err.message:"Could not import calendar.");}
      }}/></label>
      <p className="text-xs text-muted-foreground">ICS imports use the selected Impact for all events. All-day, recurring and timezone-free events are skipped. Review times and impact after import. <a className="underline" href="https://www.bls.gov/help/hlpical.htm" target="_blank" rel="noreferrer">BLS calendar information</a></p>
      {icsMessage && <p role="status" className="text-sm">{icsMessage}</p>}
      <p className="text-xs text-muted-foreground">CSV columns: title,time,impact,kind. Use ISO times with a timezone, Low/Medium/High and News/Calendar.</p>
      {eventError && <p role="alert" className="text-sm text-loss">{eventError}</p>}
      <p className="text-sm">High-impact events within ±30 min of now · {nearby.length}</p>
      {events.map(e=><div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm"><span>{e.title} · {e.kind} · {e.impact} · {new Date(e.time).toLocaleString()}</span><button onClick={()=>{if(window.confirm("Remove this calendar event?")) update({marketEvents:events.filter(x=>x.id!==e.id)});}} className="text-muted-foreground">Remove</button></div>)}
    </section>
    <section className={card}>
      <h2 className="font-semibold">Strategy Validation</h2>
      <p className="text-sm text-muted-foreground">Compare fixed EMA rules on the first 70% and final 30% of the selected candle history. Each segment starts with virtual capital of 10,000.</p>
      <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Fast EMA<input className={input} type="number" value={fast} onChange={e=>{setFast(e.target.value);setValidation(null);setFolds(null);}}/></label><label className="text-sm">Slow EMA<input className={input} type="number" value={slow} onChange={e=>{setSlow(e.target.value);setValidation(null);setFolds(null);}}/></label></div>
      <button className={button} onClick={validate}>Validate split</button>
      <button className="ml-2 rounded-md border border-border px-4 py-2" onClick={validateWalkForward}>Walk-forward</button>
      <button className="ml-2 rounded-md border border-border px-4 py-2" onClick={selectParameters}>Select parameters</button>
      {validationError && <p role="alert" className="text-sm text-loss">{validationError}</p>}
      {validation && <div className="grid gap-2 sm:grid-cols-2">{[["Earlier 70%",validation.earlier],["Holdout 30%",validation.holdout]].map(([label,r])=>{const result=r as typeof validation.earlier;return <div key={String(label)} className="rounded-md border border-border p-3 text-sm"><p className="font-medium">{String(label)}</p><p>Return {result.returnPercent.toFixed(2)}% · {result.trades.length} trades</p><p>Drawdown {result.maxDrawdown.toFixed(2)}%</p></div>;})}</div>}
      {folds && <div className="grid gap-2 sm:grid-cols-2">{folds.map((f,i)=><div key={f.from} className="rounded-md border border-border p-3 text-sm"><p>Window {i+1}</p><p>{new Date(f.from).toLocaleDateString()} – {new Date(f.to).toLocaleDateString()}</p><p>Return {f.returnPercent.toFixed(2)}% · Drawdown {f.maxDrawdown.toFixed(2)}%</p></div>)}</div>}
      {selection && <div className="grid gap-2 sm:grid-cols-2">{selection.map((s,i)=><div key={s.from} className="rounded-md border border-border p-3 text-sm"><p>Selection window {i+1}</p><p>{s.rules ? `EMA ${s.rules.fast}/${s.rules.slow}` : "No candidate with training trades"}</p>{s.holdout && <p>Holdout return {s.holdout.returnPercent.toFixed(2)}% · Drawdown {s.holdout.maxDrawdown.toFixed(2)}%</p>}</div>)}</div>}
      <p className="text-xs text-muted-foreground">Parameter selection ranks three EMA pairs by training return minus drawdown, then evaluates the selected pair on the next window.</p>
      <p className="text-xs text-muted-foreground">Uses 10 bps fees and 5 bps slippage per side. A single split does not establish future performance.</p>
    </section>
    <section className={card}>
      <h2 className="font-semibold">Paper Trading Ledger · {symbol}</h2>
      <p className="text-sm text-muted-foreground">Virtual fills at the last loaded close ({last.close}). Saved to your workspace. No real orders or fees.</p>
      <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Max exposure %<input className={input} type="number" value={exposure} onChange={e=>setExposure(e.target.value)}/></label><label className="text-sm">Max loss % of initial capital<input className={input} type="number" value={loss} onChange={e=>setLoss(e.target.value)}/></label></div>
      <button className="rounded-md border border-border px-4 py-2" onClick={saveLimits}>Save paper limits</button>
      {limitMessage && <p className="text-sm" role="status">{limitMessage}</p>}
      <p className="text-sm">Virtual cash {ledger.cash.toFixed(2)} · Units {ledger.units.toLocaleString(undefined,{maximumFractionDigits:8})} · Equity {(ledger.cash+ledger.units*last.close).toFixed(2)}</p>
      <div className="grid gap-2 sm:grid-cols-3">{[["Realized P&L",pnl.realized],["Unrealized P&L",pnl.unrealized],["Average entry",pnl.averageEntry]].map(([label,value])=><div key={label} className="rounded-md border border-border p-3 text-sm"><p className="text-muted-foreground">{label}</p><p className="font-medium">{Number(value).toFixed(4)}</p></div>)}</div>
      <p className="text-xs text-muted-foreground">Weighted average entry includes configured fees. Unrealized P&L uses the last loaded close.</p>
      <label className="block text-sm">Units<input className={input} type="number" min="0" step="any" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
      <PaperCostInputs value={paperCosts} onChange={setPaperCosts}/>
      <p className="text-xs text-muted-foreground">Costs apply to new manual paper fills. Fees are in quote currency and included in P&L.</p>
      <div className="flex flex-wrap gap-2"><button className={button} onClick={()=>fill("Buy")}>Paper buy</button><button className={button} onClick={()=>fill("Sell")}>Paper sell</button><button className="rounded-md border border-border px-4 py-2" onClick={exportJournal}>Export journal CSV</button><button className="rounded-md border border-border px-4 py-2" onClick={()=>setConfirmReset(true)}>Reset simulation</button></div>
      {confirmReset && <div className="text-sm space-x-2"><span>Reset this symbol’s saved virtual ledger?</span><button className="text-loss" onClick={()=>{update({paperLedgers:{...workspace.paperLedgers,[symbol]:createPaperLedger(10000)}});setConfirmReset(false);setPaperError("");}}>Confirm reset</button><button onClick={()=>setConfirmReset(false)}>Cancel</button></div>}
      {paperError && <p role="alert" className="text-sm text-loss">{paperError}</p>}
      <label className="block text-sm">Journal filter<select className={input} value={journalSide} onChange={e=>setJournalSide(e.target.value as "All"|"Buy"|"Sell")}><option>All</option><option>Buy</option><option>Sell</option></select></label>
      <p className="text-xs text-muted-foreground">{journalFills.length} fills · Fees {journalFills.reduce((sum,f)=>sum+(f.fee || 0),0).toFixed(4)} in quote currency. Export uses this filter.</p>
      {journalFills.slice(-10).reverse().map((f,i)=><p key={i} className="text-sm border-t border-border pt-2">{f.kind || "Legacy"} · {f.side} · {f.quantity} units at {f.price} · Fee {(f.fee || 0).toFixed(4)}{f.model?" · "+f.model:""}</p>)}
    </section>
  </div>;
}
