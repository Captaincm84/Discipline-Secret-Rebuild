import { useCallback, useEffect, useRef, useState } from "react";
import { DASHBOARD_PAGES, dashboardHash, dashboardHistoryAction, parseDashboardRoute, type DashboardRoute, type DashboardRoutePage } from "./page-routing";
const CHANGED="discipline-navigation-changed";
const marker="disciplineNavigation";
function url(route:DashboardRoute){return window.location.pathname+window.location.search+dashboardHash(route);}
function changed(){window.dispatchEvent(new Event(CHANGED));}
function replace(route:DashboardRoute){window.history.replaceState({...window.history.state},"",url(route));changed();}
function initialize(){
  const route=parseDashboardRoute(window.location.hash)||{page:"Dashboard" as const};
  if(window.history.state?.[marker])return;
  window.history.replaceState({...window.history.state,[marker]:true,base:true},"",url({page:"Dashboard"}));
  if(route.page!=="Dashboard")window.history.pushState({[marker]:true,base:false},"",url(route));
  else if(route.tab||route.content)replace(route);
  changed();
}
export function useDashboardPage():[DashboardRoutePage,(page:string)=>void]{
  const [page,setPage]=useState<DashboardRoutePage>(()=>parseDashboardRoute(window.location.hash)?.page||"Dashboard");
  useEffect(()=>{
    const sync=()=>{const route=parseDashboardRoute(window.location.hash);if(route)setPage(route.page);};
    window.addEventListener("popstate",sync);window.addEventListener("hashchange",sync);window.addEventListener(CHANGED,sync);initialize();
    return()=>{window.removeEventListener("popstate",sync);window.removeEventListener("hashchange",sync);window.removeEventListener(CHANGED,sync);};
  },[]);
  const navigate=useCallback((value:string)=>{
    if(!DASHBOARD_PAGES.includes(value as DashboardRoutePage))return;
    initialize();
    const next=value as DashboardRoutePage,current=parseDashboardRoute(window.location.hash)?.page||"Dashboard";
    if(current===next)return;
    const action=dashboardHistoryAction(current,next,window.history.state?.base===true);
    if(action==="back"){window.history.back();return;}
    if(action==="push")window.history.pushState({[marker]:true,base:false},"",url({page:next}));
    else window.history.replaceState({...window.history.state,[marker]:true},"",url({page:next}));
    setPage(next);changed();
  },[]);
  return [page,navigate];
}
export function usePageChoice<T extends string>(page:DashboardRoutePage,param:"tab"|"content",values:readonly T[],fallback:T|(()=>T)):[T,(value:T|((current:T)=>T))=>void]{
  const initial=useRef<T>(undefined as unknown as T);
  if(initial.current===undefined)initial.current=typeof fallback==="function"?fallback():fallback;
  const allowed=values.join("\u0000");
  const read=()=>{const route=parseDashboardRoute(window.location.hash),value=route?.page===page?route[param]:undefined;return values.includes(value as T)?value as T:initial.current;};
  const [value,setValue]=useState<T>(read),current=useRef(value);current.current=value;
  useEffect(()=>{
    const sync=()=>{const route=parseDashboardRoute(window.location.hash);if(route?.page===page){const next=values.includes(route[param] as T)?route[param] as T:initial.current;current.current=next;setValue(next);}};
    window.addEventListener("popstate",sync);window.addEventListener("hashchange",sync);window.addEventListener(CHANGED,sync);
    const route=parseDashboardRoute(window.location.hash);
    if(route?.page===page&&!route[param])replace({...route,[param]:current.current});
    else sync();
    return()=>{window.removeEventListener("popstate",sync);window.removeEventListener("hashchange",sync);window.removeEventListener(CHANGED,sync);};
  },[page,param,allowed]);
  const choose=useCallback((next:T|((current:T)=>T))=>{
    const selected=typeof next==="function"?next(current.current):next;
    if(!values.includes(selected))return;
    current.current=selected;setValue(selected);
    const route=parseDashboardRoute(window.location.hash);if(route?.page===page)replace({...route,[param]:selected});
  },[page,param,allowed]);
  return [value,choose];
}
export function usePageTab<T extends string>(page:DashboardRoutePage,values:readonly T[],fallback:T|(()=>T)){
  return usePageChoice(page,"tab",values,fallback);
}
