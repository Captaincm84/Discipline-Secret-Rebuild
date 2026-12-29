import {createContext,useContext,useState,type ReactNode} from "react";
import {journalSampleDay} from "./journal-sample";
import {createPaperLedger,applyPaperFill} from "./paper-ledger";
const Context=createContext({demo:false,setDemo:(_value:boolean)=>{}});
export function DemoProvider({children}:{children:ReactNode}){const[demo,setDemo]=useState(false);return <Context.Provider value={{demo,setDemo}}>{children}</Context.Provider>;}
export const useDemo=()=>useContext(Context);
export const demoDate=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
export function demoJournal(){return {days:{[demoDate()]:journalSampleDay()},samplesCleared:false};}
export function demoWorkspace(){const date=demoDate();let ledger=createPaperLedger(10000);ledger=applyPaperFill(ledger,{side:"Buy",quantity:.01,price:60000,time:date+"T09:00:00"});ledger=applyPaperFill(ledger,{side:"Sell",quantity:.01,price:60500,time:date+"T09:30:00"});return {dailyStrategies:{[date]:"Liquidity sweep + candle confirmation"},source:"manual" as const,paperLedgers:{"OpenTick:BTCUSDT":ledger},tasks:[{id:"demo-task-1",date,title:"Review trading plan",done:true,priority:"High"},{id:"demo-task-2",date,title:"Take a screen break",done:false,priority:"Medium"}],water:{[date]:{count:5,goal:8}},exercise:{[date]:3},exerciseActivities:{[date]:["Walking","Cycling","Strength"]},habits:[{id:"demo-good",date,title:"Followed Rules",type:"Good"},{id:"demo-bad",date,title:"Excessive Screen Time",type:"Bad"}]};}
/** View controls remain interactive; demo mutations never reach page handlers. */
export function DemoBoundary({children}:{children:ReactNode}) {
 const {demo}=useDemo();
 return <div onClickCapture={e=>{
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
