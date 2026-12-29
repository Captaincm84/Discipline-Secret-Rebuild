import {createContext,useContext,useState,type ReactNode} from "react";
import {createDemoJournal,DEMO_DATE} from "./demo-data";
import {createPaperLedger,applyPaperFill} from "./paper-ledger";
import {createDemoTracker} from "./demo-tracker";
const Context=createContext({demo:false,setDemo:(_value:boolean)=>{}});
export function DemoProvider({children}:{children:ReactNode}){const[demo,setDemo]=useState(false);return <Context.Provider value={{demo,setDemo}}>{children}</Context.Provider>;}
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
/** View controls remain interactive; demo mutations never reach page handlers. */
export function DemoBoundary({children}:{children:ReactNode}) {
 const {demo}=useDemo();
 return <div className="space-y-5" onClickCapture={e=>{
  if(!demo || (e.target as HTMLElement).closest("[data-demo-interactive]"))return;
  const target=(e.target as HTMLElement).closest("button,a");
  const text=(target?.getAttribute("aria-label")||target?.textContent||"").trim();
  if(/^(add|edit|delete|remove|save|clear|buy$|sell$|exit$|connect|disconnect|activate|subscribe|pay|purchase|checkout|sign out|logout|choose candle|upload|import|reset account|cancel pending)/i.test(text)){e.preventDefault();e.stopPropagation();}
 }} onChangeCapture={e=>{
  if(!demo || (e.target as HTMLElement).closest("[data-demo-interactive]"))return;
  const target=e.target as HTMLInputElement;
  const label=target.getAttribute("aria-label")||target.closest("label")?.textContent||"";
  if(!/date|filter|search|symbol|timeframe|indicator|replay|journal source|^account$|range/i.test(label)){e.preventDefault();e.stopPropagation();}
 }} onSubmitCapture={e=>{if(demo && !(e.target as HTMLElement).closest("[data-demo-interactive]")){e.preventDefault();e.stopPropagation();}}}>{children}</div>;
}
