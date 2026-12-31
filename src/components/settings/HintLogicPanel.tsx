import {useEffect,useState} from "react";
import {Save} from "lucide-react";
import {useJournalHintSettings} from "@/lib/journal-hint-settings";
import {hintNames,normalizeHintRules,tradeConditions,type HintKey,type HintMode,type HintRule,type HintProfile} from "@/lib/hint-rules";
import {useDemo} from "@/lib/demo";
const names={any:"Any result",profit:"Profit",loss:"Loss","larger-loss":"Loss > previous loss","smaller-loss":"Loss < previous loss"};
export function HintLogicPanel(){const settings=useJournalHintSettings();return <HintEditor key={settings.scope} {...settings}/>;}
function HintEditor({profile,ready,save}:ReturnType<typeof useJournalHintSettings>){
 const {demo}=useDemo();
 const [draft,setDraft]=useState<HintProfile>(profile),[dirty,setDirty]=useState(false),[saved,setSaved]=useState(false);
 const stored=JSON.stringify(profile);
 useEffect(()=>{if(!dirty)setDraft(JSON.parse(stored));},[stored,dirty]);
 const rules=normalizeHintRules(draft.profiles[draft.mode]);
 const edit=(next:HintProfile)=>{setDraft(next);setDirty(true);setSaved(false);};
 const change=(key:HintKey,patch:Partial<HintRule>)=>edit({...draft,profiles:{...draft.profiles,[draft.mode]:{...rules,[key]:{...rules[key],...patch}}}});
 const field="w-full min-w-0 rounded-md border border-border bg-background px-2 py-2 text-xs";
 return <section className="min-w-0 rounded-lg border border-border bg-card p-3 sm:p-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Journal Hint Rules</h2><p className="mt-1 text-xs text-muted-foreground">Rules for the selected Journal account. Save to apply your changes.</p></div><label className="w-full text-xs sm:w-44">Trading style<select disabled={demo||!ready} aria-label="Hint trading style" className={field+" mt-2"} value={draft.mode} onChange={e=>edit({...draft,mode:e.target.value as HintMode})}>{["Scalping","Intraday","Swing Trading"].map(m=><option key={m}>{m}</option>)}</select></label></div>
  <fieldset disabled={demo||!ready} className="mt-4 min-w-0 disabled:opacity-60"><div role="table" aria-label="Journal hint rules">
   <div role="row" className="hidden grid-cols-4 gap-3 border-b border-border p-2 text-xs font-semibold text-info md:grid">{["Hint","Duration (Less Than)","Previous Trade","Current Trade"].map(t=><span role="columnheader" key={t}>{t}</span>)}</div>
   {(Object.keys(hintNames) as HintKey[]).map(key=><div role="row" key={key} className="grid min-w-0 grid-cols-2 items-start gap-3 border-b border-border py-4 text-xs md:grid-cols-4 md:p-2">
    <div role="cell" className="col-span-2 md:col-span-1"><label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={rules[key].enabled} onChange={e=>change(key,{enabled:e.target.checked})}/>{hintNames[key]}</label></div>
    <div role="cell" className="col-span-2 md:col-span-1"><span className="mb-2 block text-muted-foreground md:hidden">Duration (Less Than)</span>{key==="qtyExceed"?<span>Same trading day</span>:<label className="flex items-center gap-2"><input aria-label={hintNames[key]+" minutes"} type="number" min="1" max="10080" className={field+" max-w-24"} value={rules[key].minutes} onChange={e=>{const n=Number(e.target.value);if(n>=1&&n<=10080)change(key,{minutes:n});}}/>min</label>}{key==="overtrading"&&<label className="mt-2 flex items-center gap-2"><input aria-label="Overtrading trade count" className={field+" max-w-24"} type="number" min="2" max="50" value={rules[key].count} onChange={e=>{const n=Number(e.target.value);if(n>=2&&n<=50)change(key,{count:n});}}/>trades</label>}</div>
    {(["previous","current"] as const).map(which=><div role="cell" key={which} className="min-w-0"><label><span className="mb-2 block capitalize text-muted-foreground md:hidden">{which} Trade</span><select aria-label={hintNames[key]+" "+which+" trade"} className={field} value={rules[key][which]} onChange={e=>change(key,{[which]:e.target.value})}>{tradeConditions.filter(c=>which==="current"||!c.includes("-loss")).map(c=><option key={c} value={c}>{names[c]}</option>)}</select></label></div>)}
   </div>)}
  </div></fieldset>
  <p className="mt-3 text-xs leading-5 text-muted-foreground">One entry hint: Revenge → Loss Recovery → Quick Trade. Exceed checks the same stock’s daily quantity baseline; a reduction resets it. Overtrading checks the rolling window and session-day count.</p>
  {!ready&&<p className="mt-2 text-xs text-warning">Select a synced MT5 account in Journal first.</p>}
  <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><button disabled={demo||!ready} className="rounded-md border border-border px-3 py-2 text-xs disabled:opacity-50" onClick={()=>edit({...draft,profiles:{...draft.profiles,[draft.mode]:normalizeHintRules()}})}>Restore defaults</button><button disabled={demo||!ready||!dirty} onClick={()=>{save(draft);setDirty(false);setSaved(true);}} className="ml-auto inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"><Save className="size-4"/>Save</button></div>
  {saved&&<p role="status" className="mt-3 text-right text-xs text-profit">Saved on this device. Account sync runs automatically.</p>}
 </section>;
}
