import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useAccess } from "@/components/access/AccessContext";
import { hideSample, restoreSamples, saveContent } from "@/lib/cms";
import type { ContentItem, ContentPage } from "@/lib/cms-model";

type DeleteProps = {page:ContentPage;title:string;item?:ContentItem;sampleKey?:string;onDeleted?:()=>void};
export function AdminPostDelete(props:DeleteProps){
  const {isAdmin}=useAccess();
  return isAdmin?<DeletePost {...props}/>:null;
}
function DeletePost({page,title,item,sampleKey,onDeleted}:DeleteProps){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const remove=async()=>{
    setBusy(true);setError("");
    try{
      if(item)await saveContent({...item,status:"archived"},true);
      else if(sampleKey)await hideSample(page,sampleKey);
      else throw Error("This post could not be identified.");
      setOpen(false);onDeleted?.();
    }catch(cause){setError(cause instanceof Error?cause.message:"The post could not be deleted. Please retry.");}
    finally{setBusy(false);}
  };
  return <>
    <button type="button" aria-label={`Delete ${title}`} title="Delete post" onClick={()=>{setError("");setOpen(true);}} className="absolute right-2 top-2 z-10 flex size-9 items-center justify-center rounded-full border border-primary bg-primary text-primary-foreground shadow-sm hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"><Trash2 className="size-4"/></button>
    {open&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"><section role="dialog" aria-modal="true" aria-label={`Delete post: ${title}`} className="w-full max-w-sm rounded-xl border border-border bg-card p-5 text-left"><h3 className="font-semibold">Delete this post?</h3><p className="mt-2 break-words text-sm font-medium">{title}</p><p className="mt-2 text-xs leading-5 text-muted-foreground">It will be removed from {page}.{sampleKey?" Use Restore sample posts on this page to bring it back.":" You can restore it from Edit saved content in Admin Dashboard → Content."}</p>{error&&<p role="alert" className="mt-3 text-sm text-loss">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button disabled={busy} onClick={()=>setOpen(false)} className="rounded-md border border-border px-3 py-2 text-sm">Cancel</button><button disabled={busy} onClick={()=>void remove()} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:brightness-110 disabled:opacity-50">{busy?"Deleting…":"Delete post"}</button></div></section></div>}
  </>;
}
export function AdminSampleRestore({page,count}:{page:ContentPage;count:number}){
  const {isAdmin}=useAccess();
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  if(!isAdmin||!count)return null;
  return <div className="flex flex-wrap items-center justify-end gap-2"><button disabled={busy} onClick={()=>{setBusy(true);setError("");void restoreSamples(page).catch(()=>setError("Unable to restore sample posts. Please retry.")).finally(()=>setBusy(false));}} className="rounded-md border border-border px-3 py-2 text-xs text-info disabled:opacity-50">{busy?"Restoring…":`Restore sample posts (${count})`}</button>{error&&<p role="alert" className="text-xs text-loss">{error}</p>}</div>;
}
