import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {useDemo} from "./demo";
import {useAccess} from "@/components/access/AccessContext";
import {isSupabaseConfigured,supabaseAuth,supabaseRest} from "./supabase";
import {localTrackerAccess,trackerAllowedAt,type TrackerAccess} from "./tracker-trial";

export const requestTrackerAccess=(start=false)=>supabaseRest<TrackerAccess>("rpc/daily_tracker_access",{method:"POST",body:JSON.stringify({p_start:start})});
type ContextValue={access:TrackerAccess|null;allowed:boolean;checking:boolean;error:string;serverNow:number;start:()=>Promise<void>;retry:()=>Promise<void>};
const Context=createContext<ContextValue>({access:null,allowed:false,checking:true,error:"",serverNow:Date.now(),start:async()=>{},retry:async()=>{}});
export function TrackerAccessProvider({children}:{children:ReactNode}) {
 const {demo}=useDemo(),{plan}=useAccess();
 const [user,setUser]=useState(()=>supabaseAuth.readSession()?.user.id||"local");
 const key=user+":"+(demo?"demo":"account");
 const [record,setRecord]=useState<{key:string;access:TrackerAccess|null;received:number;error:string}>({key,access:null,received:Date.now(),error:""});
 const [clock,setClock]=useState(Date.now());
 const generation=useRef(0);
 const starting=useRef("");
 useEffect(()=>{const changed=()=>setUser(supabaseAuth.readSession()?.user.id||"local");window.addEventListener("discipline-auth-changed",changed);return()=>window.removeEventListener("discipline-auth-changed",changed);},[]);
 const refresh=useCallback(async(start:boolean)=>{
  const shouldStart=start||starting.current===key;
  if(shouldStart)starting.current=key;
  const attempt=++generation.current;
  try {
   let access:TrackerAccess;
   if(demo)access={...localTrackerAccess(null,true),paid:false,allowed:true};
   else if(isSupabaseConfigured){
    if(user==="local")throw new Error("Sign in to start your 5-day free trial.");
    access=await requestTrackerAccess(shouldStart);
   } else {
    const storageKey="discipline.tracker-trial.preview:"+user;
    let began=localStorage.getItem(storageKey);
    if(shouldStart&&!began){began=new Date().toISOString();localStorage.setItem(storageKey,began);}
    access=localTrackerAccess(began,plan!=="Free");
   }
   if(attempt===generation.current){setRecord({key,access,received:Date.now(),error:""});setClock(Date.now());}
  }catch(cause){if(attempt===generation.current)setRecord({key,access:null,received:Date.now(),error:cause instanceof Error?cause.message:"Tracker access could not be checked. Please retry."});}
  finally{if(shouldStart&&starting.current===key)starting.current="";}
 },[key,user,demo,plan]);
 useEffect(()=>{
  void refresh(false);
  const check=()=>void refresh(false);
  const timer=window.setInterval(check,30000);
  window.addEventListener("focus",check);
  return()=>{generation.current++;window.clearInterval(timer);window.removeEventListener("focus",check);};
 },[refresh]);
 const access=record.key===key?record.access:null;
 const serverNow=access?Date.parse(access.serverNow)+clock-record.received:clock;
 const allowed=demo||Boolean(access&&trackerAllowedAt(access,serverNow));
 useEffect(()=>{
  if(!access?.expiresAt||access.paid)return;
  const delay=Math.max(1,Date.parse(access.expiresAt)-serverNow+5);
  if(delay<=1)return;
  const timer=window.setTimeout(()=>setClock(Date.now()),delay);
  return()=>window.clearTimeout(timer);
 },[access,serverNow]);
 return <Context.Provider value={{access,allowed,checking:!access&&!(record.key===key&&record.error),error:record.key===key?record.error:"",serverNow,start:()=>refresh(true),retry:()=>refresh(false)}}>{children}</Context.Provider>;
}
export const useTrackerAccess=()=>useContext(Context);
