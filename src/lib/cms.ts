import { useCallback, useEffect, useState } from "react";
import { isSupabaseConfigured, supabaseRest, supabaseContentUrl, supabaseUpload, supabaseAuth } from "./supabase";
import { RequestCache } from "./request-cache";
import { useDemo } from "./demo";
import { contentError, type ContentItem, type ContentPage, type ContentFiles } from "./cms-model";

const CHANGED = "discipline-content-changed";
const SYNC_KEY = "discipline.cms.changed";
const contentCache = new RequestCache<ContentItem[]>(60_000);
type HiddenSample = {sample_key:string};
const sampleCache = new RequestCache<HiddenSample[]>(60_000);
const assetCache = new RequestCache<string>(10*60_000);
const emptyContent:ContentItem[]=[];
const emptySamples:HiddenSample[]=[];
function invalidateCms() {
  contentCache.clear(); sampleCache.clear();
  window.dispatchEvent(new Event(CHANGED));
}
export function contentChanged() {
  invalidateCms();
  try {localStorage.setItem(SYNC_KEY,`${Date.now()}:${Math.random()}`);} catch { /* Current tab still updates. */ }
}
window.addEventListener("storage",event=>{if(event.key===SYNC_KEY)invalidateCms();});
window.addEventListener("discipline-auth-changed",()=>{contentCache.clear();sampleCache.clear();assetCache.clear();});
function useCmsResource<T>(cache:RequestCache<T>, key:string, empty:T, fetcher:()=>Promise<T>, enabled:boolean) {
  const cached=cache.peek(key);
  const [state,setState]=useState(()=>({key,data:cached?.value??empty,loading:enabled&&!cached,error:""}));
  const [version,setVersion]=useState(0);
  const reload=useCallback(()=>{cache.invalidate(key);setVersion(v=>v+1);},[cache,key]);
  useEffect(()=>{
    const changed=()=>setVersion(v=>v+1);
    const focus=()=>{if(document.visibilityState!=="hidden"&&!cache.fresh(key))changed();};
    window.addEventListener(CHANGED,changed);window.addEventListener("focus",focus);
    return()=>{window.removeEventListener(CHANGED,changed);window.removeEventListener("focus",focus);};
  },[cache,key]);
  useEffect(()=>{
    let active=true;
    if(!enabled){setState({key,data:empty,loading:false,error:""});return;}
    const previous=cache.peek(key);
    setState(current=>({key,data:previous?.value??(current.key===key?current.data:empty),loading:!previous,error:""}));
    cache.load(key,fetcher).then(data=>{if(active)setState({key,data,loading:false,error:""});})
      .catch(()=>{if(active)setState(current=>({...current,loading:false,error:"Content could not be loaded. Please try Reload."}));});
    return()=>{active=false;};
  },[cache,key,empty,fetcher,enabled,version]);
  return {...(state.key===key?state:{key,data:cached?.value??empty,loading:enabled&&!cached,error:""}),reload};
}
export async function uploadContentFiles(item: ContentItem, files: ContentFiles, progress: (text: string) => void) {
  const next = { ...item };
  for (const kind of ["cover", "media", "document"] as const) {
    const file = files[kind]; if (!file) continue;
    progress(`Uploading ${kind === "media" ? "video" : kind === "document" ? "PDF" : "image"}…`);
    next[`${kind}_path`] = await supabaseUpload("cms-media", file, `cms/${item.id}`);
  }
  return next;
}
export async function saveContent(item: ContentItem, existing: boolean) {
  const error = contentError(item, {}, item.status === "published"); if (error) throw Error(error);
  const { created_at, updated_at, ...fields } = item;
  const rows = await supabaseRest<ContentItem[]>(existing ? `site_content?id=eq.${item.id}&updated_at=eq.${encodeURIComponent(updated_at)}` : "site_content", {
    method: existing ? "PATCH" : "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(fields),
  });
  if (!rows?.length) throw Error("This item changed in another window. Reload the content list and edit the latest version.");
  contentChanged(); return rows[0];
}
export function useContent(page: ContentPage, manage = false) {
  const user=supabaseAuth.readSession()?.user.id||"local";
  const fetcher=useCallback(async()=>{
    const all:ContentItem[]=[];
    for(let offset=0;;offset+=100){
      const rows=await supabaseRest<ContentItem[]>(`site_content?select=*&page=eq.${encodeURIComponent(page)}${manage?"":"&status=eq.published"}&order=created_at.desc,id.desc&limit=100&offset=${offset}`);
      all.push(...rows);if(rows.length<100)break;
    }
    return all;
  },[page,manage,user]);
  const result=useCmsResource(contentCache,`${user}:${page}:${manage}`,emptyContent,fetcher,isSupabaseConfigured);
  return {items:result.data,error:result.error,loading:result.loading,reload:result.reload};
}
export function useHiddenSamples(page:ContentPage){
  const {demo}=useDemo();
  const user=supabaseAuth.readSession()?.user.id||"local";
  const fetcher=useCallback(()=>supabaseRest<HiddenSample[]>(`site_hidden_samples?select=sample_key&page=eq.${encodeURIComponent(page)}`),[page,user]);
  const result=useCmsResource(sampleCache,`${user}:${page}`,emptySamples,fetcher,isSupabaseConfigured&&!demo);
  return {hidden:new Set(result.data.map(row=>row.sample_key)),error:result.error,reload:result.reload};
}
export async function hideSample(page:ContentPage,sample_key:string){
  await supabaseRest("site_hidden_samples?on_conflict=page,sample_key",{method:"POST",headers:{Prefer:"resolution=ignore-duplicates"},body:JSON.stringify({page,sample_key})});
  contentChanged();
}
export async function restoreSamples(page:ContentPage){
  // Removing a visibility marker restores the original sample post; no post or file is deleted.
  await supabaseRest(`site_hidden_samples?page=eq.${encodeURIComponent(page)}`,{method:"DELETE"});contentChanged();
}
export function useContentAsset(path:string){
  const user=supabaseAuth.readSession()?.user.id||"local",key=`${user}:${path}`;
  const [version,setVersion]=useState(0);
  const [state,setState]=useState(()=>({key,url:assetCache.fresh(key)?assetCache.peek(key)!.value:"",error:""}));
  useEffect(()=>{
    let active=true;
    if(!path){setState({key,url:"",error:""});return;}
    const load=()=>assetCache.load(key,()=>supabaseContentUrl(path))
      .then(url=>{if(active)setState({key,url,error:""});})
      .catch(()=>{if(active)setState(current=>({...current,key,error:"File unavailable. Please retry."}));});
    if(assetCache.fresh(key))setState({key,url:assetCache.peek(key)!.value,error:""});
    else setState(current=>current.key===key?current:{key,url:"",error:""});
    void load();
    const remaining=Math.max(1000,10*60_000-(Date.now()-(assetCache.peek(key)?.at||Date.now())));
    const timer=window.setTimeout(()=>setVersion(v=>v+1),remaining);
    return()=>{active=false;window.clearTimeout(timer);};
  },[path,key,version]);
  return {url:state.key===key?state.url:"",error:state.key===key?state.error:"",retry:()=>{assetCache.invalidate(key);setVersion(v=>v+1);}};
}
