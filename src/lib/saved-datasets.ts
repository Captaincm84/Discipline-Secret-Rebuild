import type { Candle } from "./market-scanner";

export type SavedDataset = { id:string; owner:string; name:string; savedAt:string; groups:[string,Candle[]][] };
const database="smm-market-datasets";
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(database,1);
    request.onupgradeneeded=()=>{ const store=request.result.createObjectStore("datasets",{keyPath:"id"}); store.createIndex("owner","owner"); };
    request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(request.error || Error("Cannot open local storage."));
  });
}
async function operation<T>(mode: IDBTransactionMode, run: (store:IDBObjectStore)=>IDBRequest<T>): Promise<T> {
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("datasets",mode), request=run(tx.objectStore("datasets"));
    tx.oncomplete=()=>{db.close();resolve(request.result);};
    tx.onerror=()=>{db.close();reject(tx.error || Error("Local dataset operation failed."));};
    tx.onabort=()=>{db.close();reject(tx.error || Error("Local dataset operation cancelled."));};
  });
}
export function listDatasets(owner:string) { return operation("readonly",store=>store.index("owner").getAll(owner) as IDBRequest<SavedDataset[]>); }
export async function getDataset(owner:string,id:string) {
  const record=await operation("readonly",store=>store.get(id) as IDBRequest<SavedDataset|undefined>);
  if (!record || record.owner!==owner) throw Error("Dataset not found.");
  return record;
}
export async function saveDataset(owner:string,name:string,groups:Map<string,Candle[]>) {
  if (!name.trim() || !groups.size) throw Error("Enter a name and load candles first.");
  const existing=await listDatasets(owner);
  if (existing.length>=20) throw Error("Local limit is 20 datasets. Remove one before saving another.");
  const record:SavedDataset={id:crypto.randomUUID(),owner,name:name.trim().slice(0,100),savedAt:new Date().toISOString(),groups:[...groups]};
  await operation("readwrite",store=>store.put(record));
}
export async function deleteDataset(owner:string,id:string) {
  const records=await listDatasets(owner);
  if (!records.some(r=>r.id===id)) throw Error("Dataset not found.");
  await operation("readwrite",store=>store.delete(id));
}
