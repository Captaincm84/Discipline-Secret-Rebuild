import { useEffect, useState } from "react";
import { supabaseAuth } from "@/lib/supabase";
import { deleteDataset, getDataset, listDatasets, saveDataset, type SavedDataset } from "@/lib/saved-datasets";
import type { Candle } from "@/lib/market-scanner";

export function SavedDatasets({groups,onLoad}: {groups:Map<string,Candle[]>;onLoad:(groups:Map<string,Candle[]>,name:string)=>void}) {
  const owner=supabaseAuth.readSession()?.user.id || "local";
  const [items,setItems]=useState<Pick<SavedDataset,"id"|"name"|"savedAt">[]>([]);
  const [name,setName]=useState(""), [message,setMessage]=useState("");
  async function refresh() { try { setItems((await listDatasets(owner)).map(({id,name,savedAt})=>({id,name,savedAt}))); } catch { setMessage("Browser dataset storage is unavailable."); } }
  useEffect(()=>{void refresh();},[owner]);
  async function save() {
    try { await saveDataset(owner,name,groups); setName(""); setMessage("Dataset saved in this browser."); await refresh(); }
    catch(e) { setMessage(e instanceof Error ? e.message : "Save failed."); }
  }
  async function load(id:string) {
    try { const record=await getDataset(owner,id); onLoad(new Map(record.groups),record.name); setMessage("Dataset loaded."); }
    catch(e) { setMessage(e instanceof Error ? e.message : "Load failed."); }
  }
  async function remove(id:string) {
    if (!window.confirm("Delete this local saved dataset?")) return;
    try { await deleteDataset(owner,id); setMessage("Dataset deleted."); await refresh(); }
    catch(e) { setMessage(e instanceof Error ? e.message : "Delete failed."); }
  }
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <h2 className="font-semibold">Saved Market Datasets</h2>
    <p className="text-xs text-muted-foreground">Stored on this browser only. Save loaded candles to reopen them later.</p>
    <div className="flex flex-wrap gap-2"><input className="rounded-md border border-border bg-background px-3 py-2" placeholder="Dataset name" value={name} onChange={e=>setName(e.target.value)}/><button disabled={!groups.size || !name.trim()} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" onClick={save}>Save current data</button></div>
    {items.map(item=><div key={item.id} className="flex flex-wrap items-center gap-3 border-t border-border pt-2 text-sm"><span className="flex-1">{item.name} · {new Date(item.savedAt).toLocaleString()}</span><button onClick={()=>load(item.id)} className="text-primary">Load</button><button onClick={()=>remove(item.id)} className="text-muted-foreground">Delete</button></div>)}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
