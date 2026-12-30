/** Small in-memory cache. Invalidation cannot be undone by an older pending request. */
export class RequestCache<T> {
  private values = new Map<string, { value: T; at: number }>();
  private pending = new Map<string, Promise<T>>();
  private versions = new Map<string, number>();
  private epoch = 0;
  private maxAge: number;
  private now: () => number;
  constructor(maxAge: number, now = () => Date.now()) { this.maxAge=maxAge; this.now=now; }
  peek(key: string) { return this.values.get(key); }
  fresh(key: string) { const entry=this.peek(key); return !!entry && this.now()-entry.at<this.maxAge; }
  invalidate(key: string) { this.values.delete(key); this.pending.delete(key); this.versions.set(key,(this.versions.get(key)||0)+1); }
  clear() { this.epoch++; this.values.clear(); this.pending.clear(); this.versions.clear(); }
  load(key: string, fetcher: () => Promise<T>): Promise<T> {
    if (this.fresh(key)) return Promise.resolve(this.peek(key)!.value);
    const pending=this.pending.get(key); if (pending) return pending;
    const epoch=this.epoch, version=this.versions.get(key)||0;
    const promise=Promise.resolve().then(fetcher).then(value=>{
      if(this.epoch===epoch && (this.versions.get(key)||0)===version) this.values.set(key,{value,at:this.now()});
      return value;
    }).finally(()=>{if(this.pending.get(key)===promise)this.pending.delete(key);});
    this.pending.set(key,promise); return promise;
  }
}
