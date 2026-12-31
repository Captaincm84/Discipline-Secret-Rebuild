import {watchForexQuote,type ForexSnapshot} from "@/lib/watchlist-forex";
import {useEffect,useMemo,useState} from "react";
import {Plus,RefreshCw,Trash2,ChevronDown} from "lucide-react";
import {useAccountWorkspace} from "@/lib/account-workspace";
import {supabaseAuth,supabaseRest} from "@/lib/supabase";
import {useJournalReport} from "@/lib/journal-report";
import {useDemo} from "@/lib/demo";
import {parseCryptoTick,formatWatchNumber as number,formatWatchPrice,formatWatchVolume,type WatchMarket} from "@/lib/watchlist-live";
import {SymbolSearch} from "./SymbolSearch";
type Market=WatchMarket;
type Item={id:string;symbol:string;market:Market;group:string};
type Quote={symbol:string;market:Market;last?:number|null;change?:number|null;percent?:number|null;volume?:number|null;at?:string;source?:string;error?:string;direction?:"up"|"down"};
const initial:Item[]=[{id:"btc",symbol:"BTCUSDT",market:"Crypto",group:"Crypto"},{id:"eth",symbol:"ETHUSDT",market:"Crypto",group:"Crypto"},{id:"gold",symbol:"XAUUSD",market:"Forex",group:"Forex"},{id:"eur",symbol:"EURUSD",market:"Forex",group:"Forex"},{id:"reliance",symbol:"RELIANCE.NS",market:"India",group:"India"},{id:"apple",symbol:"AAPL",market:"US Stocks",group:"US Stocks"}];
export function Watchlist(){
 const workspace=useAccountWorkspace(),report=useJournalReport(),{demo}=useDemo();
 const items=demo?initial:workspace.data.watchlist||initial;
 const [market,setMarket]=useState<Market>("Crypto"),[symbol,setSymbol]=useState(""),[collapsed,setCollapsed]=useState<string[]>([]),[quotes,setQuotes]=useState<Quote[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(""),[revision,setRevision]=useState(0),[streamState,setStreamState]=useState("Connecting");
 const userId=supabaseAuth.readSession()?.user.id;
 const forexAccountId=report.selectedAccountId||workspace.data.accountId||"";
 const key=items.map(i=>i.market+":"+i.symbol).join(","),cryptoKey=items.filter(i=>i.market==="Crypto").map(i=>i.symbol).join(",");
 useEffect(()=>{setQuotes(rows=>rows.filter(q=>q.market!=="Forex"));},[forexAccountId,userId]);
 const merge=(rows:Quote[])=>setQuotes(previous=>{
  const next=previous.filter(q=>items.some(i=>i.symbol===q.symbol&&i.market===q.market));
  for(const row of rows){const index=next.findIndex(q=>q.symbol===row.symbol&&q.market===row.market),old=next[index];
   if(old?.at&&row.at&&Date.parse(old.at)>Date.parse(row.at)&&!row.error)continue;
   const direction=old?.last!==undefined&&old.last!==null&&row.last!==undefined&&row.last!==null&&old.last!==row.last?(row.last>old.last?"up":"down"):old?.direction;
   const value={...old,...row,error:row.error,direction} as Quote;if(index<0)next.push(value);else next[index]=value;
  }return next;
 });
 useEffect(()=>{
  if(demo||!cryptoKey){setStreamState(demo?"Demo":"No crypto symbols");return;}
  let socket:WebSocket|null=null,timer:ReturnType<typeof setTimeout>|undefined,active=true,retries=0,lastTick=Date.now();
  const connect=()=>{if(!active||document.hidden)return;setStreamState("Connecting");try{
   socket=new WebSocket("wss://data-stream.binance.vision/stream?streams="+cryptoKey.split(",").map(s=>s.toLowerCase()+"@ticker").join("/"));
   socket.onmessage=event=>{try{const q=parseCryptoTick(JSON.parse(event.data),cryptoKey.split(","));if(q&&active){lastTick=Date.now();retries=0;setStreamState("Live");merge([q]);}}catch{}};
   socket.onerror=()=>{if(active)setStreamState("Polling fallback");};
   socket.onclose=()=>{if(active&&!document.hidden){setStreamState("Polling fallback");timer=setTimeout(connect,Math.min(30000,2000*2**Math.min(retries++,4)));}};
  }catch{setStreamState("Polling fallback");timer=setTimeout(connect,15000);}};
  const closeSocket=()=>{if(socket){socket.onclose=null;socket.onmessage=null;socket.close();socket=null;}};
  const visibility=()=>{clearTimeout(timer);closeSocket();if(document.hidden)setStreamState("Paused");else connect();};
  document.addEventListener("visibilitychange",visibility);connect();
  const heartbeat=setInterval(()=>{if(!document.hidden&&Date.now()-lastTick>30000&&socket?.readyState===WebSocket.OPEN)socket.close();},15000);
  return()=>{active=false;clearTimeout(timer);clearInterval(heartbeat);document.removeEventListener("visibilitychange",visibility);closeSocket();};
 },[key,cryptoKey,demo]);
 useEffect(()=>{
  const controller=new AbortController();let inFlight=false,stockQuotes:Quote[]|null=null,stockNext=0;
  async function load(){if(inFlight)return;inFlight=true;setLoading(true);setError("");try{
   if(demo){setQuotes(initial.map((i,index)=>({...i,last:[60000,2400,2630,1.08,2800,190][index],change:index%3===0?-2:3,percent:index%3===0?-.4:.6,volume:12000,source:"Demo sample",at:"2026-12-28T10:00:00Z"})));return;}
   const results:Quote[]=[],refreshStocks=!stockQuotes||Date.now()>=stockNext;
   const remote=items.filter(i=>i.market==="Crypto"||(i.market!=="Forex"&&refreshStocks));
   if(!refreshStocks&&stockQuotes)results.push(...stockQuotes);
   if(remote.length){let session=supabaseAuth.readSession();if(session?.expires_at&&session.expires_at*1000<Date.now()+60000)session=await supabaseAuth.refresh(session);
    const response=await fetch("/api/watchlist-quotes?symbols="+encodeURIComponent(remote.map(i=>i.market+":"+i.symbol).join(",")),{signal:controller.signal,headers:session?{Authorization:"Bearer "+session.access_token}:{}}),d=await response.json();
    results.push(...(response.ok?d.quotes:remote.map(i=>({...i,error:d.error||"Market feed unavailable"}))));
    if(refreshStocks){stockQuotes=results.filter(q=>q.market==="India"||q.market==="US Stocks");stockNext=Date.now()+(stockQuotes.some(q=>q.source?.includes("intraday"))?60000:1800000);}
   }
   const forex=items.filter(i=>i.market==="Forex");if(forex.length){
    if(!userId)results.push(...forex.map(i=>({...i,error:"Sign in and connect MT5 to load Forex"})));
    else try{
     const query=new URLSearchParams({select:"id,last_sync_at,mt5_snapshot",provider:"eq.MT5",user_id:"eq."+userId,order:"last_sync_at.desc.nullslast",limit:"1",...(forexAccountId?{id:"eq."+forexAccountId}:{})});
     const rows=await supabaseRest<Array<{id:string;last_sync_at?:string;mt5_snapshot?:ForexSnapshot}>>("api_connections?"+query,{signal:controller.signal});
     if(!rows.length)results.push(...forex.map(i=>({...i,error:"Connect MT5 or select the correct broker account"})));
     else results.push(...forex.map(i=>watchForexQuote(i.symbol,rows[0].mt5_snapshot)));
    }catch{results.push(...forex.map(i=>({...i,error:"MT5 feed temporarily unavailable"})));}
   }
   if(!controller.signal.aborted)merge(results);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Quotes unavailable");}finally{inFlight=false;if(!controller.signal.aborted)setLoading(false);}}
  void load();const timer=setInterval(()=>{if(!document.hidden)void load();},15000);const resume=()=>{if(!document.hidden)void load();};document.addEventListener('visibilitychange',resume);
  return()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',resume);};
 },[key,forexAccountId,userId,demo,revision]);
 const groups=useMemo(()=>[...new Set(items.map(i=>i.group))],[key,items.map(i=>i.group).join(",")]);
 return <div className="mx-auto w-full max-w-5xl space-y-3 sm:space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-lg font-semibold sm:text-xl">Watchlist</h1><div className="flex items-center gap-3"><span role="status" className={'text-[11px] '+(streamState==='Live'?'text-profit':'text-muted-foreground')}>{demo?'Demo prices':cryptoKey?'Crypto · '+streamState:'Auto refresh'}</span><button disabled={loading} onClick={()=>setRevision(n=>n+1)} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs disabled:opacity-50"><RefreshCw className="size-4"/>Refresh</button></div></div>
  <form onSubmit={e=>{e.preventDefault();if(demo)return;const clean=symbol.trim().toUpperCase();if(!/^[A-Z0-9._-]{1,32}$/.test(clean)){setError("Enter a valid ticker");return;}if(items.length>=20){setError("Maximum 20 symbols");return;}if(items.some(i=>i.symbol===clean&&i.market===market)){setError("Symbol already added");return;}workspace.update({watchlist:[...items,{id:crypto.randomUUID(),symbol:clean,market,group:market}]});setSymbol("");setError("");}} className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-[150px_1fr_auto]">
   <select disabled={demo} aria-label="Watchlist market" value={market} onChange={e=>{setMarket(e.target.value as Market);setSymbol('');}} className="rounded border border-border bg-background p-2 text-sm">{["India","US Stocks","Forex","Crypto"].map(m=><option key={m}>{m}</option>)}</select><SymbolSearch market={market} value={symbol} onChange={setSymbol} disabled={demo}/><button disabled={demo} className="flex items-center justify-center gap-1 rounded bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50"><Plus className="size-4"/>Add</button>
  </form>
  {error&&<p role="alert" className="text-xs text-loss">{error}</p>}{demo&&<p className="text-xs text-warning">Demo prices · read only</p>}
  <div className="overflow-x-auto rounded-lg border border-border bg-card"><table className="w-full min-w-[340px] table-fixed text-[10px] sm:min-w-[600px] sm:text-sm tabular-nums"><colgroup>{["27%","19%","17%","13%","18%","6%"].map((width,index)=><col key={index} style={{width}}/>)}</colgroup><thead className="text-[10px] text-muted-foreground sm:text-xs"><tr>{["Symbol","Last","Chg","Chg%","Vol",""] .map(t=><th className="border-b border-border px-1 py-2 text-right sm:px-3 sm:py-3 first:text-left" key={t}>{t}</th>)}</tr></thead>{groups.map(g=><tbody key={g}><tr><td colSpan={6} className="bg-background/60 px-3 py-2"><button onClick={()=>setCollapsed(old=>old.includes(g)?old.filter(x=>x!==g):[...old,g])} className="flex items-center gap-2 text-xs uppercase text-muted-foreground"><ChevronDown className={"size-4 "+(collapsed.includes(g)?"-rotate-90":"")}/>{g}</button></td></tr>{!collapsed.includes(g)&&items.filter(i=>i.group===g).map(i=>{const q=quotes.find(q=>q.symbol===i.symbol&&q.market===i.market),tone=(q?.change||0)<0?"text-loss":(q?.change||0)>0?"text-profit":"text-muted-foreground";return <tr key={i.id} className="border-b border-border/50 hover:bg-background/30"><td className="px-1 py-2 sm:px-3 sm:py-2.5" title={[q?.error,q?.source,q?.at?new Date(q.at).toLocaleString():""].filter(Boolean).join(" · ")}><b className="text-[10px] sm:text-xs">{i.symbol}</b>{q?.error&&<span aria-label={q.error} className="ml-1 text-warning">•</span>}</td><td key={String(q?.last)} className={'px-1 py-2 sm:px-3 sm:py-2.5 text-right whitespace-nowrap '+tone+(q?.direction==='up'?' quote-up':q?.direction==='down'?' quote-down':'')}>{formatWatchPrice(q?.last,i.market,i.symbol)}</td><td className={"px-1 py-2 sm:px-3 sm:py-2.5 text-right whitespace-nowrap "+tone}>{number(q?.change)}</td><td className={"px-1 py-2 sm:px-3 sm:py-2.5 text-right whitespace-nowrap "+tone}>{q?.percent===null||q?.percent===undefined?"—":q.percent.toFixed(2)+"%"}</td><td className="px-1 py-2 sm:px-3 sm:py-2.5 text-right whitespace-nowrap">{formatWatchVolume(q?.volume)}</td><td className="px-0.5 sm:px-2"><button disabled={demo} aria-label={"Remove "+i.symbol} onClick={()=>workspace.update({watchlist:items.filter(x=>x.id!==i.id)})} className="p-0.5 text-muted-foreground hover:text-loss disabled:opacity-40 sm:p-1"><Trash2 className="size-3 sm:size-3.5"/></button></td></tr>;})}</tbody>)}</table>{!items.length&&<p className="p-6 text-center text-sm text-muted-foreground">Add a symbol above.</p>}</div>
  <p className="text-xs leading-5 text-muted-foreground">Crypto streams live with automatic reconnect. MT5 quotes refresh every 15 seconds while connected. US stocks use intraday data when supported by your feed; otherwise stocks show end-of-day prices. Prices may be delayed under market rules.</p>
  <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Data sources &amp; status{quotes.some(q=>q.error)?" · feed attention needed":""}</summary><ul className="mt-2 space-y-2">{quotes.map(q=><li key={q.market+q.symbol} className={q.error?"text-warning":""}>{q.symbol}: {q.error||q.source||"Unavailable"}{q.at?" · "+new Date(q.at).toLocaleString():""}</li>)}</ul></details>
 </div>;
}
