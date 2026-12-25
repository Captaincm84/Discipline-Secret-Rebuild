import { useEffect, useRef, useState } from "react";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { defaultPortfolioLimits, portfolioExposure, validatePortfolioLimits } from "@/lib/portfolio-limits";
import type { Candle } from "@/lib/market-scanner";
import { fetchCryptoMarks } from "@/lib/crypto-marks";
import { cryptoSymbols } from "@/lib/crypto-market-data";

function localDateTime(iso: string) {
  const date=new Date(iso); if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
export function PortfolioRiskPanel({symbol,candle}: {symbol:string; candle:Candle}) {
  const {data,update}=useAccountWorkspace();
  const config=data.portfolioLimits || defaultPortfolioLimits;
  const [currency,setCurrency]=useState(config.currency), [capital,setCapital]=useState(String(config.capital)), [limit,setLimit]=useState(String(config.maxExposurePercent));
  const [enabled,setEnabled]=useState(config.enabled), [price,setPrice]=useState(String(config.marks[symbol]?.price || candle.close));
  const [rate,setRate]=useState(config.marks[symbol] ? String(config.marks[symbol].quoteToAccount) : "");
  const [asOf,setAsOf]=useState(localDateTime(config.marks[symbol]?.asOf || candle.time));
  const [message,setMessage]=useState("");
  const [autoMarks,setAutoMarks]=useState(false), [loadingMarks,setLoadingMarks]=useState(false);
  const latest=useRef({data,update,config}); latest.current={data,update,config};
  async function refreshCryptoMarks() {
    if (latest.current.config.currency!=="USDT") return;
    const symbols=[symbol,...Object.entries(latest.current.data.paperLedgers || {}).filter(([,l])=>l.units>0).map(([s])=>s)];
    if (!symbols.some(s=>cryptoSymbols.some(c=>c===s))) { setMessage("No supported crypto symbols to refresh."); return; }
    setLoadingMarks(true);
    try {
      const marks=await fetchCryptoMarks(symbols);
      if (latest.current.config.currency!=="USDT") return;
      const current=latest.current.config;
      latest.current.update({portfolioLimits:{...current,marks:{...current.marks,...marks}}});
      setMessage(`Refreshed ${Object.keys(marks).length} Binance USDT marks.`);
    } catch(e) { setMessage(e instanceof Error ? e.message : "Crypto mark refresh failed."); }
    finally { setLoadingMarks(false); }
  }
  const refreshRef=useRef(refreshCryptoMarks); refreshRef.current=refreshCryptoMarks;
  useEffect(()=>{
    if (!autoMarks || config.currency!=="USDT") return;
    const timer=window.setInterval(()=>{ if (!document.hidden) void refreshRef.current(); },300000);
    return ()=>window.clearInterval(timer);
  },[autoMarks,config.currency]);
  const input="w-full rounded-md border border-border bg-background px-3 py-2";
  let summary: ReturnType<typeof portfolioExposure> | null=null;
  try { summary=portfolioExposure(data.paperLedgers || {},config); } catch { /* Invalid saved configuration is reported when saving. */ }
  function saveSettings() {
    try {
      const next={...config,currency:currency.trim().toUpperCase(),capital:Number(capital),maxExposurePercent:Number(limit),enabled};
      validatePortfolioLimits(next);
      const changed=next.currency!==config.currency;
      if (changed) next.marks={};
      update({portfolioLimits:next}); setCurrency(next.currency); setRate("");
      setMessage(changed ? "Currency saved. Re-enter all conversion marks for the new currency." : "Portfolio settings saved.");
    } catch(e) { setMessage(e instanceof Error ? e.message : "Invalid settings."); }
  }
  function saveMark() {
    try {
      const p=Number(price), r=Number(rate), timestamp=Date.parse(asOf);
      if (![p,r].every(n=>Number.isFinite(n)&&n>0) || !Number.isFinite(timestamp)) throw Error("Enter a positive price, conversion rate and valid time.");
      update({portfolioLimits:{...config,marks:{...config.marks,[symbol]:{price:p,quoteToAccount:r,asOf:new Date(timestamp).toISOString()}}}});
      setMessage(`Mark saved for ${symbol} in ${config.currency}.`);
    } catch(e) { setMessage(e instanceof Error ? e.message : "Invalid mark."); }
  }
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <h2 className="font-semibold">Cross-Symbol Portfolio Risk</h2>
    <p className="text-sm text-muted-foreground">Gross virtual position exposure is converted into one account currency. Each symbol retains its separate paper cash balance.</p>
    <div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">Account currency<input className={input} value={currency} onChange={e=>setCurrency(e.target.value)}/></label>
      <label className="text-sm">Portfolio capital<input className={input} type="number" value={capital} onChange={e=>setCapital(e.target.value)}/></label>
      <label className="text-sm">Max gross exposure %<input className={input} type="number" value={limit} onChange={e=>setLimit(e.target.value)}/></label></div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Enforce portfolio limit on paper buys</label>
    <button className="rounded-md bg-primary px-4 py-2 text-primary-foreground" onClick={saveSettings}>Save portfolio settings</button>
    <div className="border-t border-border pt-3 space-y-2"><h3 className="font-medium">Automatic Crypto Marks</h3>
      <p className="text-xs text-muted-foreground">Binance USDT prices can be used directly only when the saved account currency is USDT. Other conversions remain manual.</p>
      <button disabled={config.currency!=="USDT" || loadingMarks} className="rounded-md border border-border px-4 py-2 disabled:opacity-50" onClick={refreshCryptoMarks}>{loadingMarks ? "Refreshing…" : "Refresh crypto marks"}</button>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={config.currency!=="USDT"} checked={autoMarks} onChange={e=>setAutoMarks(e.target.checked)}/> Refresh every 5 minutes while this panel is open</label>
    </div>
    <div className="border-t border-border pt-3 space-y-2"><h3 className="font-medium">Valuation mark · {symbol}</h3>
      <p className="text-xs text-muted-foreground">Enter the quote price and the value of one quote-currency unit in {config.currency}. Marks older than 24 hours block new buys when enforcement is on.</p>
      <div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">Quote price<input className={input} type="number" step="any" value={price} onChange={e=>setPrice(e.target.value)}/></label>
        <label className="text-sm">Quote to {config.currency}<input className={input} type="number" step="any" value={rate} onChange={e=>setRate(e.target.value)}/></label>
        <label className="text-sm">Mark as of<input className={input} type="datetime-local" value={asOf} onChange={e=>setAsOf(e.target.value)}/></label></div>
      <button className="rounded-md border border-border px-4 py-2" onClick={saveMark}>Save mark</button>
    </div>
    {summary && <div className="text-sm border-t border-border pt-3 space-y-1"><p>Gross exposure · {summary.total===null ? "Incomplete" : `${summary.total.toFixed(2)} ${config.currency}`} · Limit {summary.limit.toFixed(2)} {config.currency}</p>
      {summary.missing.length>0 && <p className="text-loss">Missing or stale marks: {summary.missing.join(", ")}</p>}
      {summary.positions.map(p=><p key={p.symbol}>{p.symbol} · {p.exposure.toFixed(2)} {config.currency}</p>)}</div>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
