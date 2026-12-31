import {supabaseAuth} from "./supabase";
import {initialDemoChoice} from "./demo-preference";
import {createContext,useContext,useEffect,useState,type ReactNode} from "react";
import {createDemoJournal,DEMO_DATE} from "./demo-data";
import {createPaperLedger,applyPaperFill} from "./paper-ledger";
import {createDemoTracker} from "./demo-tracker";
const Context=createContext({demo:false,setDemo:(_value:boolean)=>{}});
const preferenceKey=(id:string)=>"discipline.demo-choice.v1:"+id;
function readDemoChoice(){
 const id=supabaseAuth.readSession()?.user.id;if(!id)return false;
 try{const saved=localStorage.getItem(preferenceKey(id)),returning=Boolean(localStorage.getItem("discipline.workspace.v1:"+id));const value=initialDemoChoice(saved,returning);if(saved===null)localStorage.setItem(preferenceKey(id),String(value));return value;}catch{return true;}
}
export function DemoProvider({children}:{children:ReactNode}){
 const[demo,updateDemo]=useState(readDemoChoice);
 useEffect(()=>{const sync=()=>updateDemo(readDemoChoice());window.addEventListener("discipline-auth-changed",sync);const storage=(e:StorageEvent)=>{if(e.key?.startsWith("discipline.demo-choice.v1:")||e.key==="discipline-secrets.supabase-session.v1")sync();};window.addEventListener("storage",storage);return()=>{window.removeEventListener("discipline-auth-changed",sync);window.removeEventListener("storage",storage);};},[]);
 const setDemo=(value:boolean)=>{const id=supabaseAuth.readSession()?.user.id;if(id)try{localStorage.setItem(preferenceKey(id),String(value));}catch{}updateDemo(value);};
 return <Context.Provider value={{demo,setDemo}}>{children}</Context.Provider>;
}
export const useDemo=()=>useContext(Context);
export const demoDate=()=>DEMO_DATE;
export const demoJournal=createDemoJournal;
export function demoWorkspace(){
 const journal=demoJournal(),dates=Object.keys(journal.days);
 let ledger=createPaperLedger(10000);
 for(const [index,date] of dates.entries()){
  const profit=index%6===0?-5:12+index%4;
  ledger=applyPaperFill(ledger,{side:"Buy",quantity:.01,price:60000,time:date+"T09:00:00"});
  ledger=applyPaperFill(ledger,{side:"Sell",quantity:.01,price:60000+profit/.01,time:date+"T09:30:00"});
 }
 return {dailyStrategies:Object.fromEntries(dates.map(date=>[date,journal.days[date].strategy])),source:"manual" as const,paperLedgers:{"OpenTick:BTCUSDT":ledger},
 ...createDemoTracker(dates)
 };
}
let lastDemoWarning=0;
export function warnDemoReadOnly(){if(Date.now()-lastDemoWarning<500)return;lastDemoWarning=Date.now();window.setTimeout(()=>window.dispatchEvent(new Event("discipline-demo-readonly")),0);}
/** View controls remain interactive; demo mutations never reach page handlers. */
export function DemoBoundary({children}:{children:ReactNode}) {
 const {demo}=useDemo();
 return <div className="space-y-5" onPointerDownCapture={e=>{if(demo&&(e.target as HTMLElement).closest(":disabled,[aria-disabled=\"true\"]"))warnDemoReadOnly();}} onClickCapture={e=>{
  if(!demo || (e.target as HTMLElement).closest("[data-demo-interactive]"))return;
  const target=(e.target as HTMLElement).closest("button,a");
  const text=(target?.getAttribute("aria-label")||target?.textContent||"").trim();
  if(/^(add|edit|delete|remove|save|clear|buy$|sell$|exit$|connect|disconnect|activate|subscribe|pay|purchase|checkout|sign out|logout|choose candle|upload|import|reset account|cancel pending)/i.test(text)){warnDemoReadOnly();e.preventDefault();e.stopPropagation();}
 }} onChangeCapture={e=>{
  if(!demo || (e.target as HTMLElement).closest("[data-demo-interactive]"))return;
  const target=e.target as HTMLInputElement;
  const label=target.getAttribute("aria-label")||target.closest("label")?.textContent||"";
  if(!/date|filter|search|symbol|timeframe|indicator|replay|journal source|^account$|range/i.test(label)){warnDemoReadOnly();e.preventDefault();e.stopPropagation();}
 }} onSubmitCapture={e=>{if(demo && !(e.target as HTMLElement).closest("[data-demo-interactive]")){warnDemoReadOnly();e.preventDefault();e.stopPropagation();}}}>{children}</div>;
}
