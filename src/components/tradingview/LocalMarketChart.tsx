import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Minus, Plus, RefreshCw } from "lucide-react";
import type { Candle } from "@/lib/candle";
import { isSupabaseConfigured, supabaseAuth } from "@/lib/supabase";

const binanceIntervals:Record<string,string>={"1":"1m","5":"5m","15":"15m","60":"1h","240":"4h",D:"1d",W:"1w"};

async function loadCandles(symbol:string, interval:string, signal:AbortSignal):Promise<Candle[]> {
  if (/^BINANCE:[A-Z0-9]{5,24}$/.test(symbol)) {
    const params=new URLSearchParams({symbol:symbol.slice(8),interval:binanceIntervals[interval],limit:"100"});
    const response=await fetch("https://data-api.binance.vision/api/v3/klines?"+params,{signal});
    if (!response.ok) throw Error("Binance market data is unavailable.");
    const data=await response.json();
    if (!Array.isArray(data)) throw Error("Unexpected market data.");
    return data.map(row=>({time:new Date(Number(row[0])).toISOString(),open:Number(row[1]),high:Number(row[2]),low:Number(row[3]),close:Number(row[4]),volume:Number(row[5])}))
      .filter(c=>[c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)&&c.low>0&&c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close));
  }
  let session=supabaseAuth.readSession();
  if (!isSupabaseConfigured || !session) throw Error("Market data connection requires a signed-in account.");
  if (session.expires_at && session.expires_at*1000<Date.now()+60000) session=await supabaseAuth.refresh(session);
  const response=await fetch("/api/chart-data?"+new URLSearchParams({symbol,interval}),{signal,headers:{Authorization:"Bearer "+session.access_token}});
  const data=await response.json();
  if (!response.ok) throw Error(data.error || "Market data is unavailable.");
  if (!Array.isArray(data.candles)) throw Error("Unexpected market data.");
  return data.candles;
}

export function LocalMarketChart({symbol,interval,fullscreen,legacy}:{symbol:string;interval:string;fullscreen:boolean;legacy:()=>void}) {
  const [candles,setCandles]=useState<Candle[]>([]);
  const [error,setError]=useState("");
  const [revision,setRevision]=useState(0);
  const [count,setCount]=useState(60);
  const [offset,setOffset]=useState(0);
  const [updated,setUpdated]=useState("");
  const [autoRefresh,setAutoRefresh]=useState(false);
  const drag=useRef<{x:number;offset:number}|null>(null);
  const crypto=symbol.startsWith("BINANCE:");
  useEffect(()=>{setCandles([]);setUpdated("");setOffset(0);setAutoRefresh(false);},[symbol,interval]);
  useEffect(()=>{
    if (!crypto && !autoRefresh) return;
    const timer=window.setInterval(()=>{if(!document.hidden)setRevision(n=>n+1);},crypto?30000:120000);
    return ()=>window.clearInterval(timer);
  },[crypto,autoRefresh]);
  useEffect(()=>{
    const controller=new AbortController();
    setError("");
    void loadCandles(symbol,interval,controller.signal).then(data=>{
      if (!controller.signal.aborted) {setCandles(data);setUpdated(new Date().toLocaleTimeString());if(!data.length)setError("No candles available.");}
    }).catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:"Market data is unavailable.");});
    return ()=>controller.abort();
  },[symbol,interval,revision]);
  const end=Math.max(0,candles.length-offset), shown=candles.slice(Math.max(0,end-count),end);
  const min=shown.length?Math.min(...shown.map(c=>c.low)):0, max=shown.length?Math.max(...shown.map(c=>c.high)):1;
  const span=Math.max(max-min,Math.abs(max)*.001,0.000001), bottom=min-span*.05, top=max+span*.05;
  const y=(price:number)=>18+(top-price)/(top-bottom)*266;
  const step=550/Math.max(1,shown.length);
  const move=(event:PointerEvent<SVGSVGElement>)=>{
    if (!drag.current) return;
    const width=event.currentTarget.getBoundingClientRect().width;
    if (!width) return;
    const delta=Math.round((event.clientX-drag.current.x)/width*640/step);
    setOffset(Math.min(Math.max(0,candles.length-count),Math.max(0,drag.current.offset+delta)));
  };
  return <div className={fullscreen?"flex min-h-[60vh] flex-1 flex-col":"min-w-0"}>
    <div className="flex items-center justify-end gap-1 border-b border-border px-2 py-1.5">
      {!crypto&&<label className="mr-auto flex items-center gap-1 text-[10px] text-muted-foreground"><input type="checkbox" checked={autoRefresh} onChange={e=>setAutoRefresh(e.target.checked)}/>Auto refresh</label>}
      <button aria-label="Zoom out" disabled={count>=100} onClick={()=>{setCount(n=>Math.min(100,n+10));setOffset(0);}} className="rounded border border-border p-1.5 disabled:opacity-40"><Minus className="size-3.5"/></button>
      <button aria-label="Zoom in" disabled={count<=15} onClick={()=>{setCount(n=>Math.max(15,n-10));setOffset(0);}} className="rounded border border-border p-1.5 disabled:opacity-40"><Plus className="size-3.5"/></button>
      <button aria-label="Refresh market data" onClick={()=>setRevision(n=>n+1)} className="rounded border border-border p-1.5"><RefreshCw className="size-3.5"/></button>
    </div>
    {error ? <div className="flex min-h-64 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground">
      <p>{error}</p><button onClick={legacy} className="rounded border border-border px-3 py-1.5 text-foreground">Show existing chart (external links)</button>
    </div> : !shown.length ? <div role="status" className="grid min-h-64 place-items-center text-xs text-muted-foreground">Loading market data…</div> :
      <svg viewBox="0 0 640 330" role="img" aria-label={symbol+" candlestick chart"} className="min-h-64 w-full flex-1 cursor-grab touch-pan-y bg-[#10141c] active:cursor-grabbing"
        onPointerDown={event=>{drag.current={x:event.clientX,offset};event.currentTarget.setPointerCapture(event.pointerId);}}
        onPointerMove={move} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
        {Array.from({length:6},(_,i)=>{const p=top-(top-bottom)*i/5, py=y(p);return <g key={i}>
          <line x1="0" x2="550" y1={py} y2={py} stroke="#303846" strokeDasharray="3 4"/>
          <text x="557" y={py+4} fill="#aab5c5" fontSize="11">{p.toLocaleString("en-US",{maximumFractionDigits:4})}</text>
        </g>;})}
        {shown.map((c,i)=>{const x=(i+.5)*step, color=c.close>=c.open?"#22c6a0":"#f05267";return <g key={c.time}>
          <line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={color}/>
          <rect x={x-step*.32} y={Math.min(y(c.open),y(c.close))} width={Math.max(1,step*.64)} height={Math.max(1,Math.abs(y(c.open)-y(c.close)))} fill={color}/>
          <title>{new Date(c.time).toLocaleString()} · O {c.open} H {c.high} L {c.low} C {c.close}</title>
        </g>;})}
        {[0,1,2,3,4].map(i=>{const index=Math.min(shown.length-1,Math.floor((shown.length-1)*i/4));const date=new Date(shown[index].time);return <text key={i} x={Math.max(5,Math.min(510,index*step))} y="314" fill="#aab5c5" fontSize="11">{interval==="D"||interval==="W"?date.toLocaleDateString(undefined,{month:"short",day:"numeric"}):date.toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit",hour12:false})}</text>;})}
      </svg>}
    {updated&&<p className="px-2 py-1 text-right text-[10px] text-muted-foreground">Updated {updated} · Drag to view earlier candles</p>}
  </div>;
}
