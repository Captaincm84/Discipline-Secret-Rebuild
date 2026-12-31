import {useJournalHintSettings} from "@/lib/journal-hint-settings";
import {nextIndiaDay,isCurrentAnalysisDay} from "@/lib/analysis-day";
import {useDemo} from "@/lib/demo";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrainCircuit, LoaderCircle, Crown } from "lucide-react";
import { tradingBehaviour, QUICK_TRADE_MINUTES } from "@/lib/trading-behaviour";
import { useJournalReport } from "@/lib/journal-report";
import { supabaseAuth, supabaseRest, isSupabaseConfigured } from "@/lib/supabase";
import { useAccess } from "@/components/access/AccessContext";
import { JournalInsights } from "./JournalInsights";
import { JournalChat } from "./JournalChat";
import { journalInsights } from "@/lib/journal-insights";

type Result = { analysis: string; model: string; trades: number; snapshotAt: string | null; syncedAt: string | null; generatedAt?: string; nextAt?:string };
async function analysisSession() {
  let session = supabaseAuth.readSession();
  if (!session) throw new Error("Sign in to analyze your MT5 data.");
  if (session.expires_at && session.expires_at * 1000 < Date.now() + 60_000) session = await supabaseAuth.refresh(session);
  return session;
}

export function AIAnalysisPage({ onUpgrade, onOpenJournal }: { onUpgrade?: () => void; onOpenJournal?: () => void }) {
  const report = useJournalReport();
  const hintSettings=useJournalHintSettings();
  const { plan, isAdmin } = useAccess();
  return <div className="mx-auto w-full max-w-4xl space-y-3">
    <div className="flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-3">
      <label className="flex w-full flex-col gap-1.5 text-sm sm:max-w-xs">Journal source <select value={report.source} onChange={event=>{
        if (event.target.value === "mt5" && plan !== "Elite" && !isAdmin) { onUpgrade?.(); return; }
        report.setSource(event.target.value as "manual" | "mt5");
      }} className="w-full rounded-md border border-border bg-background px-2 py-1.5"><option value="manual">Manual</option><option value="mt5">MT5</option></select></label>
      {report.source === "mt5" && <label className="flex w-full flex-col gap-1.5 text-sm sm:max-w-xs">Account <select value={report.selectedAccountId} onChange={event=>report.selectMt5Account(event.target.value)} className="w-full rounded-md border border-border bg-background px-2 py-1.5"><option value="">Auto</option>{report.mt5Accounts.map(account=><option key={account.id} value={account.id}>{account.mt5_login} · {account.mt5_server}</option>)}</select></label>}
      {onOpenJournal && <button onClick={onOpenJournal} className="text-sm text-primary">Open Journal</button>}
    </div>
    <AIAnalysisContent key={report.source + ":" + (report.mt5Account?.id || "manual")} onUpgrade={onUpgrade}/>
  </div>;
}

function AIAnalysisContent({ onUpgrade }: { onUpgrade?: () => void }) {
  const {demo}=useDemo();
  const { plan, isAdmin, isAccessReady } = useAccess();
  const currentReport = useJournalReport();
  const accountId = currentReport.mt5Account?.id;
  const accountLabel = currentReport.mt5Account ? currentReport.mt5Account.mt5_login + " · " + currentReport.mt5Account.mt5_server : undefined;
  const open = true;
  const report = useJournalReport();
  const hintSettings=useJournalHintSettings();
  const analysisEntries=useMemo(()=>demo?report.entries.map(e=>({...e,isSample:false})):report.entries,[demo,report.entries]);
  const liveBehaviour=useMemo(()=>tradingBehaviour(analysisEntries.filter(e=>!e.isSample),report.source,hintSettings.rules),[analysisEntries,report.source,hintSettings.rules]);
  const liveStats = useMemo(() => {
    const trades = analysisEntries.filter(e=>!e.isSample && (report.source === "mt5" || !!(e.trade.exit || e.trade.exitTime || e.trade.exitPrice || e.trade.profit))).map(e => e.trade);
    let wins = 0, losses = 0, grossWin = 0, grossLoss = 0, ws = 0, ls = 0, maxWin = 0, maxLoss = 0;
    const corrections = new Map<string, number>();
    for (const t of trades) {
      const pnl = Number(t.profit) || 0;
      if (pnl > 0) { wins++; grossWin += pnl; ws++; ls=0; }
      else if (pnl < 0) { losses++; grossLoss -= pnl; ls++; ws=0; }
      else { ws=0; ls=0; }
      maxWin=Math.max(maxWin,ws); maxLoss=Math.max(maxLoss,ls);
      if (t.correction && !/^(none|n\/a|-)$/i.test(t.correction)) corrections.set(t.correction,(corrections.get(t.correction)||0)+1);
    }
    const money=(n:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:report.currency||"USD",maximumFractionDigits:2}).format(n);
    const insights=journalInsights(analysisEntries,report.source);
    const ranked=[...insights.sessions.map(g=>({...g,label:"Session: "+g.label})),...insights.patterns.map(g=>({...g,label:"Setup: "+g.label}))].filter(g=>g.sufficient).sort((a,b)=>b.net-a.net);
    const describe=(g:typeof ranked[number])=>g.label+" | "+money(g.net)+" ("+g.count+" trades, "+g.days+" days)";
    const positive=ranked.filter(g=>g.net>0).slice(0,3).map(describe);
    const negative=ranked.filter(g=>g.net<0).reverse().slice(0,3).map(describe);
    const mistakes=[...corrections].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([label,count])=>label+" ("+count+" tagged trades)");
    return {count:trades.length,wins,losses,rate:trades.length?wins/trades.length*100:0,net:grossWin-grossLoss,avgWin:wins?grossWin/wins:0,avgLoss:losses?grossLoss/losses:0,maxWin,maxLoss,positive,negative,mistakes,money};
  }, [analysisEntries, report.currency, report.source]);
  const cacheKey=`discipline.ai-report.v5:${supabaseAuth.readSession()?.user.id||"local"}:${report.source}:${accountId||"manual"}`;
  type SavedReport={highlights?: Array<{label:string;text:string}>;createdAt:number;stats:Omit<typeof liveStats,"money">;behaviour:{rulesVersion?:number;quickCount:number;overtradingCount?:number;qtyExceedCount?:number;lossRecoveryCount?:number;revengeCount?:number;sessions:typeof liveBehaviour.sessions}};
  const readReport=():SavedReport|null=>{if(demo)return null;try{return JSON.parse(localStorage.getItem(cacheKey)||localStorage.getItem(cacheKey.replace(".v5:",".v4:"))||"null");}catch{return null;}};
  const [saved,setSaved]=useState<SavedReport|null>(readReport);
  const [clock,setClock]=useState(Date.now());
  const [nextAt,setNextAt]=useState<number>(0);
  const currentSaved=saved&&isCurrentAnalysisDay(saved.createdAt,clock)?saved:null;
  const stats=currentSaved?{...currentSaved.stats,money:liveStats.money}:liveStats;
  const legacyHints=Boolean(currentSaved&&currentSaved.behaviour.rulesVersion!==7);
  const behaviour=currentSaved?{quick:{size:legacyHints?0:currentSaved.behaviour.quickCount},overtrading:{size:legacyHints?0:currentSaved.behaviour.overtradingCount||0},qtyExceed:{size:legacyHints?0:currentSaved.behaviour.qtyExceedCount||0},lossRecovery:{size:legacyHints?0:currentSaved.behaviour.lossRecoveryCount||0},revenge:{size:legacyHints?0:currentSaved.behaviour.revengeCount||0},sessions:currentSaved.behaviour.sessions}:liveBehaviour;
  const generated=!!currentSaved;
  const reportReady=!currentSaved;
  const aiReady=clock>=nextAt;
  const [generating,setGenerating]=useState(false);
  const reviewScope=report.source==="mt5"?"mt5:"+accountId:"manual";
  useEffect(()=>{
    if(demo || !isSupabaseConfigured || !accountId && report.source==="mt5")return;
    let active=true;
    void supabaseRest<SavedReport|null>("rpc/daily_journal_review",{method:"POST",body:JSON.stringify({p_scope:reviewScope})}).then(value=>{if(active&&value){setSaved(value);if(!demo)try{localStorage.setItem(cacheKey,JSON.stringify(value));}catch{}}}).catch(()=>{});
    return()=>{active=false;};
  },[reviewScope,cacheKey,demo]);
  const generate=async()=>{
    if(!reportReady||generating)return;
    setGenerating(true);setError("");
    try {
      const {money,...serializable}=liveStats;
      const insights=journalInsights(analysisEntries,report.source);
      const highlights=([ ["Most profitable QTY",insights.quantities],["Most profitable session",insights.sessions],["Most profitable hour range",insights.hours],["Most profitable strategy",insights.patterns] ] as const).map(([label,groups])=>{
        const best=groups.find(g=>g.net>0);
        return {label,text:best?`${best.label} · ${money(best.net)} · ${best.count} trades${best.sufficient?"":" · small sample"}`:"No positive recorded result."};
      });
      let value:SavedReport={createdAt:Date.now(),stats:serializable,highlights,behaviour:{rulesVersion:7,quickCount:liveBehaviour.quick.size,overtradingCount:liveBehaviour.overtrading.size,qtyExceedCount:liveBehaviour.qtyExceed.size,lossRecoveryCount:liveBehaviour.lossRecovery.size,revengeCount:liveBehaviour.revenge.size,sessions:liveBehaviour.sessions}};
      if(!demo&&isSupabaseConfigured)value=await supabaseRest<SavedReport>("rpc/daily_journal_review",{method:"POST",body:JSON.stringify({p_scope:reviewScope,p_report:value})});
      setSaved(value);if(!demo)try{localStorage.setItem(cacheKey,JSON.stringify(value));}catch{}
    }catch{setError("The analysis could not be saved. Please try again when your account connection is available.");}
    finally{setGenerating(false);}
  };
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const visibleResult=result&&isCurrentAnalysisDay(result.generatedAt,clock)?result:null;
  useEffect(()=>{const timer=window.setTimeout(()=>setClock(Date.now()),Math.max(1,nextIndiaDay(clock)-Date.now()+10));return ()=>window.clearTimeout(timer);},[clock]);
  const [providerStatus, setProviderStatus] = useState<"checking" | "ready" | "unavailable">("checking");
  const enhancementConfigured = providerStatus === "ready";
  const providerChecked = useRef(false);
  const [accessError,setAccessError]=useState("");
  const [access, setAccess] = useState<"checking" | "allowed" | "denied" | "error">("checking");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    setClock(Date.now()); const clockInterval=window.setInterval(()=>setClock(Date.now()),1000*30);
    if(demo||!isSupabaseConfigured){setAccess(demo||plan==="Elite"||isAdmin?"allowed":"denied");return ()=>window.clearInterval(clockInterval);}
    const controller = new AbortController();
    let checking = false;
    const verify = async () => {
      if (checking || request.current || controller.signal.aborted) return;
      checking = true;
      try {
        const session = await analysisSession();
        const params = new URLSearchParams();
        if (accountId) { params.set("accountId", accountId); if (!providerChecked.current) params.set("checkProvider", "1"); }
        const response = await fetch("/api/ai-analysis"+(params.size ? "?" + params : ""), { signal: controller.signal, headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
        const data = await response.json().catch(()=>null);
        if (!response.ok || typeof data?.allowed !== "boolean") throw new Error(data?.error || `Analysis service unavailable (HTTP ${response.status}). Please retry after the deployment is ready.`);
        if (!controller.signal.aborted) {
          setAccess(data.allowed ? "allowed" : "denied");
          if(data.allowed){if (data.providerStatus) { providerChecked.current = true; setProviderStatus(data.providerStatus === "ready" ? "ready" : "unavailable"); } if(data.nextAt)setNextAt(Date.parse(data.nextAt));if(data.result?.analysis)setResult(data.result);}
          if (!data.allowed) { setResult(null); setError(""); }
        }
      } catch(cause) {
        if (!controller.signal.aborted){setAccess("error");setAccessError(cause instanceof Error?cause.message:"Could not connect to the analysis service.");}
      } finally { checking = false; }
    };
    void verify();
    const interval = window.setInterval(() => void verify(), 30_000);
    return () => { controller.abort(); window.clearInterval(interval); window.clearInterval(clockInterval); };
  }, [open,accountId,demo,plan,isAdmin]);
  const analyze = async () => {
    if (demo || request.current || access !== "allowed" || !accountId || !aiReady) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true); setError("");
    try {
      const session = await analysisSession();
      const response = await fetch("/api/ai-analysis", { method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ question: "Return three sections only: Positive Points, Negative Points, Improvement Steps. Sort by entry time. Quick Trade: previous consecutive trade was profitable and current trade lost, with a nonnegative entry-to-entry gap less than 10 minutes. QTY Exceed: process entries chronologically with an independent baseline for each journal trading date and symbol. First valid positive quantity sets the baseline. Whenever quantity drops below the immediately previous valid quantity for that date and symbol, reset the baseline to that reduced quantity, even if an older quantity was smaller. Otherwise keep the baseline unchanged. Flag only current losing trades strictly above the baseline; no flag at the baseline or for profit/flat trades. Never use another day, another symbol or future trades as the baseline. Loss Recovery: both consecutive trades lost and entry-to-entry gap is nonnegative and less than 10 minutes. Revenge: both consecutive trades lost, entry gap is nonnegative and less than 5 minutes, and current absolute loss is greater than the previous absolute loss. Show only one entry hint with priority Revenge, then Loss Recovery, then Quick Trade. Equal consecutive losses under 10 minutes count as Loss Recovery. A previous flat trade triggers neither. These labels do not infer intent; no exit-time or quantity-increase requirement applies. Overtrading: third or later entry in a rolling 15-minute window, or third or later entry in one Tokyo, London or New York session-day. Use actual timestamps, skip missing inputs and highlight 3 or more session losses separately. These are rule labels, not proof of trading intent. Do not speculate about intent.", consent: true, accountId, hintRules:hintSettings.rules }) });
      const data = await response.json().catch(() => null);
      if (response.status === 502 && !controller.signal.aborted) setProviderStatus("unavailable");
      if (response.status === 403 && data?.code === "ELITE_REQUIRED") {
        if (!controller.signal.aborted) setAccess("denied");
        return;
      }
      if(data?.nextAt)setNextAt(Date.parse(data.nextAt));
      if (!response.ok || !data?.analysis) throw new Error(data?.error || "AI Analysis is unavailable. Check the server setup.");
      if (!controller.signal.aborted) setResult(data);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Analysis failed.");
    } finally {
      if (request.current === controller) { request.current = null; setLoading(false); }
    }
  };
  const close = () => { request.current?.abort(); request.current = null; setLoading(false); setError(""); };
  return <>
    {open && <div className="mx-auto w-full max-w-4xl">
      <section aria-labelledby="ai-analysis-title" className="w-full rounded-lg border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3"><h2 id="ai-analysis-title" className="flex items-center gap-2 font-semibold"><BrainCircuit className="size-5 text-primary"/>AI Analysis</h2></div>
        {access === "checking" && <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin"/>Checking membership…</p>}
        {access === "denied" && <div className="mt-4 rounded-md border border-warning/30 bg-warning/10 p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><Crown className="size-4 text-warning"/>Upgrade to Elite</h3><p className="mt-1 text-xs text-muted-foreground">AI Analysis is available only with an active Elite Membership.</p><p className="mt-2 text-xs text-warning">Turn on Demo mode to see this feature in detail.</p>{onUpgrade && <button onClick={() => { close(); onUpgrade(); }} className="mt-3 rounded-md bg-warning px-4 py-2 text-sm font-semibold text-black">View plans</button>}</div>}
        {access === "error" && <p role="alert" className="mt-4 text-sm text-loss">{accessError}</p>}
        {access === "allowed" && <>
        {demo&&<p className="mt-3 text-xs text-info">Demo analysis uses the sample journal locally. No AI provider or account data is sent.</p>}
        <p className="mt-3 text-xs text-muted-foreground">{accountLabel ? `Account: ${accountLabel}. Review the selected account across all available dates.` : "Review your manual journal across available dates. AI enhancement requires a synced MT5 account."}</p>
        {report.source === "mt5" && accountId && <p role="status" className="mt-2 text-xs text-muted-foreground">{providerStatus === "checking" ? "Checking AI enhancement connection…" : providerStatus === "ready" ? "AI provider key and model are available. Enhancement runs only when requested." : "AI enhancement is unavailable. Journal insights remain available."}</p>}
        <button disabled={generating || !reportReady || report.loading || (report.source==="mt5"&&!accountId)} onClick={()=>void generate()} className="mt-3 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{generating?"Saving…":"Generate Analysis"}</button>{currentSaved&&<p className="mt-2 text-xs text-muted-foreground">Generated {new Date(currentSaved.createdAt).toLocaleString()} · Next report available {new Date(nextIndiaDay(currentSaved.createdAt)).toLocaleString()}</p>}
        {!generated && visibleResult&&<article className="mt-4 rounded-lg border border-border p-3"><p className="mb-2 text-xs text-muted-foreground">Saved AI analysis · {visibleResult.generatedAt?new Date(visibleResult.generatedAt).toLocaleString():"previous request"}</p><div className="whitespace-pre-wrap text-sm">{visibleResult.analysis}</div></article>}
        {error && !generated && <p role="alert" className="mt-3 text-sm text-loss">{error}</p>}
        {generated && <div className="mt-4 space-y-3">
          <p className="text-xs text-warning">Reviewed {stats.count} closed trades across available dates. Calculated journal review.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[
            ["Total Trades",String(stats.count),"text-info"],
            ["Win Rate",stats.rate.toFixed(1)+"%",!stats.count||stats.rate===50?"text-info":stats.rate>50?"text-profit":"text-loss"],["Net P&L",stats.money(stats.net),stats.net>0?"text-profit":stats.net<0?"text-loss":"text-info"],
            ["Average Win / Loss",<><span className="text-profit">{stats.money(stats.avgWin)}</span><span className="text-muted-foreground"> / </span><span className="text-loss">{stats.money(-stats.avgLoss)}</span></>,""],
            ["Maximum Winning Streak",String(stats.maxWin),"text-profit"],["Maximum Losing Streak",String(stats.maxLoss),"text-loss"]
          ].map(([label,value,tone])=><section key={String(label)} className="rounded-lg border border-border bg-background p-3"><p className="text-xs text-muted-foreground">{label}</p><b className={`mt-1 block text-lg tabular-nums ${tone}`}>{value}</b></section>)}</div>
          <section className="rounded-lg border border-profit/35 bg-profit/5 p-4"><h3 className="font-semibold text-profit">Positive Points</h3><ul className="mt-2 space-y-1.5 text-sm">{(currentSaved?.highlights||stats.positive.map(text=>({label:"Recorded positive point",text}))).map(point=><li key={point.label}><b>{point.label}</b> <span className="text-muted-foreground">{point.text}</span></li>)}</ul></section>
          <section className="rounded-lg border border-loss/35 bg-loss/5 p-4"><h3 className="font-semibold text-loss">Negative Points</h3><ul className="mt-2 space-y-1 text-sm">{[...stats.mistakes,...stats.negative].map(x=><li key={x}>• {x}</li>)}{behaviour.quick.size>0&&<li className="text-warning">Quick Trades: {behaviour.quick.size} losing entries matching your saved Quick Trade rules.</li>}{behaviour.overtrading.size>0&&<li className="text-warning">Overtrading: {behaviour.overtrading.size} entries matched your saved Overtrading window/session and result filters.</li>}{behaviour.qtyExceed.size>0&&<li className="text-warning">QTY Exceed: {behaviour.qtyExceed.size} trades exceeded the latest reduced quantity baseline for the same symbol and trading day, matching your saved result filters.</li>}{behaviour.lossRecovery.size>0&&<li className="text-warning">Loss Recovery: {behaviour.lossRecovery.size} entries matching your saved Loss Recovery rules, excluding Revenge. This label does not imply intent.</li>}{behaviour.revenge.size>0&&<li className="text-loss">Revenge: {behaviour.revenge.size} entries matching your saved Revenge rules. This label does not establish intent.</li>}{behaviour.sessions.filter(g=>g.losses>=3).length>0&&<li className="font-semibold text-loss">High losses: {behaviour.sessions.filter(g=>g.losses>=3).length} session-days with 3 or more losing trades.</li>}{legacyHints&&<li className="text-muted-foreground">This saved report uses earlier hint rules. Updated hint counts will appear in your next daily report.</li>}{!legacyHints&&!stats.mistakes.length&&!stats.negative.length&&!behaviour.quick.size&&!behaviour.overtrading.size&&!behaviour.qtyExceed.size&&!behaviour.lossRecovery.size&&!behaviour.revenge.size&&!behaviour.sessions.length&&<li className="text-muted-foreground">No negative patterns identified from the available data.</li>}</ul>{behaviour.sessions.length>0&&<details className="mt-3 text-xs"><summary className="cursor-pointer">Session warning details</summary><div className="mt-2 space-y-1">{behaviour.sessions.map(g=><p key={g.day+g.session}>{g.day} · {g.session}: {g.trades} trades, <span className="text-loss">{g.losses} losses ({stats.money(-Math.abs(g.loss))} gross loss)</span></p>)}</div></details>}</section>
          <section className="rounded-lg border-2 border-info/60 bg-info/10 p-4"><h3 className="text-lg font-bold text-info">Improvement Steps</h3><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">{behaviour.quick.size>0&&<li>Review rapid entries and record a deliberate pause and confirmation before the next entry.</li>}{behaviour.sessions.length>0&&<li>Review the session after the third entry and compare your actual activity with your planned limit.</li>}{behaviour.sessions.some(g=>g.losses>=3)&&<li>Review the losing entries separately and document which rules or conditions were present.</li>}<li>Review recorded corrections and verify the conditions behind each tagged mistake.</li><li>Compare losing patterns with profitable setups; document what was different.</li><li>Record setup confirmation and planned limits for the next session review.</li></ol></section>
          <details className="rounded-lg border border-border p-3 text-xs text-muted-foreground"><summary className="cursor-pointer text-sm">Data limitations</summary><p className="mt-2">Only available closed trades are included. Missing annotations cannot establish trade intent, discipline or talent. Streaks follow close order; behaviour tags use MT5 entry timestamps or manual journal time. Missing entry timestamps are not guessed. These warnings are journal rules, not proof of mistakes.</p></details>
          {enhancementConfigured && report.source === "mt5" && accountId ? <div className="flex flex-wrap items-center gap-2"><button disabled={loading || !aiReady} onClick={()=>void analyze()} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{loading&&<LoaderCircle className="size-4 animate-spin"/>}{loading?"Analyzing...":"Enhance with AI"}</button><span className="text-xs text-muted-foreground">Optional: sends up to 200 recent MT5 trades, session and setup labels to OpenRouter, at most once per day (India time).</span></div> : <p className="text-xs text-muted-foreground">{demo?"Sample journal analysis is ready above.":"AI enhancement requires a connected AI provider, an active Elite membership and a synced MT5 account. Journal insights remain available above."}</p>}
          {error && <p role="alert" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">{error}</p>}
          {nextAt>clock&&<p className="text-xs text-muted-foreground">Next AI enhancement: {new Date(nextAt).toLocaleString()}</p>}{visibleResult && <article className="rounded-lg border border-border p-3"><p className="mb-2 text-xs text-muted-foreground">{visibleResult.model} · {visibleResult.trades} closed trades</p><div className="whitespace-pre-wrap text-sm leading-relaxed">{visibleResult.analysis}</div></article>}
          <p className="text-xs text-muted-foreground">Educational journal review, not investment advice. AI can make mistakes.</p>
        </div>}
        </>}
        {isAccessReady && (plan === "Elite" || isAdmin) && <JournalChat/>}
      </section>
    </div>}
  </>;
}
