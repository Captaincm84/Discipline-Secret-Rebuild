import { useState } from "react";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { candleVolumeCap, checkLimitOrders, type PaperLimitOrder, type PaperFillModel } from "@/lib/paper-limit-orders";
import { createPaperLedger } from "@/lib/paper-ledger";
import { defaultPaperLimits } from "@/lib/paper-limits";
import type { Candle } from "@/lib/market-scanner";
import { checkPortfolioBuy, defaultPortfolioLimits } from "@/lib/portfolio-limits";
import { PaperCostInputs, initialPaperCostFields, paperCostsFromFields } from "./PaperCostInputs";

export function PaperLimitOrders({ symbol, candle }: { symbol: string; candle: Candle }) {
  const {data,update} = useAccountWorkspace();
  const orders = data.paperLimitOrders?.[symbol] || [];
  const [side,setSide] = useState<"Buy"|"Sell">("Buy");
  const [kind,setKind] = useState<"Limit"|"Stop">("Limit");
  const [model,setModel] = useState<PaperFillModel>("Close");
  const [costs,setCosts]=useState(initialPaperCostFields);
  const [maxFill,setMaxFill]=useState("");
  const [participation,setParticipation]=useState("");
  const [quantity,setQuantity] = useState("1"), [limit,setLimit] = useState(String(candle.close));
  const [message,setMessage] = useState("");
  const input = "w-full rounded-md border border-border bg-background px-3 py-2";
  function add() {
    const qty=Number(quantity), price=Number(limit);
    if (![qty,price].every(n=>Number.isFinite(n)&&n>0) || orders.length>=100) { setMessage("Enter positive quantity and limit. Maximum 100 orders per symbol."); return; }
    const order: PaperLimitOrder = {id:crypto.randomUUID(),side,kind,quantity:qty,limit:price,placedAfter:candle.time,status:"Pending"};
    update({paperLimitOrders:{...data.paperLimitOrders,[symbol]:[...orders,order]}}); setMessage("Paper order queued.");
  }
  function check() {
    try {
    const parsed=paperCostsFromFields(costs);
    const cap=maxFill.trim()?Number(maxFill):undefined;
    const participationPercent=participation.trim()?Number(participation):undefined;
    const volumeCap=participationPercent===undefined?undefined:candleVolumeCap(candle.volume,participationPercent);
    const ledger=data.paperLedgers?.[symbol] || createPaperLedger(10000);
    const result = checkLimitOrders(orders,ledger,candle,data.paperLimits || defaultPaperLimits,10000,
      (ledger,fill)=>checkPortfolioBuy(symbol,fill,{...data.paperLedgers,[symbol]:ledger},data.portfolioLimits || defaultPortfolioLimits),model,parsed,cap,volumeCap,participationPercent);
    const count=result.ledger.fills.length-ledger.fills.length;
    update({paperLimitOrders:{...data.paperLimitOrders,[symbol]:result.orders},paperLedgers:{...data.paperLedgers,[symbol]:result.ledger}});
    setMessage(`${count} paper fills recorded using the ${model} model.`);
    } catch(e) { setMessage(e instanceof Error?e.message:"Could not check paper orders."); }
  }
  function cancel(id: string) {
    update({paperLimitOrders:{...data.paperLimitOrders,[symbol]:orders.map(o=>o.id===id ? {...o,status:"Cancelled"} : o)}});
  }
  return <section className="rounded-xl border border-border bg-card p-4 space-y-3">
    <h2 className="font-semibold">Paper Limit & Stop Orders · {symbol}</h2>
    <p className="text-sm text-muted-foreground">Simulation only. Check a later closed candle using the selected fill model. Existing risk limits still apply.</p>
    <label className="block text-sm">Fill model<select className={input} value={model} onChange={e=>setModel(e.target.value as PaperFillModel)}><option>Close</option><option>Candle range</option></select></label>
    <p className="text-xs text-muted-foreground">Candle range uses high/low to detect a trigger and the open for gaps. Intracandle order and liquidity are unknown. Fill times use the candle timestamp.</p>
    <PaperCostInputs value={costs} onChange={setCosts}/>
    <label className="block text-sm">Maximum units per order per candle (optional)<input className={input} type="number" min="0" step="any" placeholder="Unlimited" value={maxFill} onChange={e=>setMaxFill(e.target.value)}/></label>
    <label className="block text-sm">Maximum share of this candle's volume (optional, %)<input className={input} type="number" min="0.01" max="100" step="any" placeholder="No volume cap" value={participation} onChange={e=>setParticipation(e.target.value)}/></label>
    <p className="text-xs text-muted-foreground">When enabled, all paper orders together can fill up to this share of the current candle's volume. Use only when volume is reported in asset units. MT5 Forex volume is often tick count, so this cap may not represent traded quantity.</p>
    <p className="text-xs text-muted-foreground">Partial fills continue on later candles. A triggered stop remainder uses the next candle's open or close, depending on the model.</p>
    <p className="text-xs text-muted-foreground">Costs apply when checking orders. Limit prices cap adverse slippage.</p>
    <div className="grid gap-2 sm:grid-cols-4"><label className="text-sm">Order type<select className={input} value={kind} onChange={e=>setKind(e.target.value as "Limit"|"Stop")}><option>Limit</option><option>Stop</option></select></label>
      <label className="text-sm">Side<select className={input} value={side} onChange={e=>setSide(e.target.value as "Buy"|"Sell")}><option>Buy</option><option>Sell</option></select></label>
      <label className="text-sm">Quantity<input className={input} type="number" min="0" step="any" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
      <label className="text-sm">Trigger price<input className={input} type="number" min="0" step="any" value={limit} onChange={e=>setLimit(e.target.value)}/></label></div>
    <div className="flex flex-wrap gap-2"><button className="rounded-md bg-primary px-4 py-2 text-primary-foreground" onClick={add}>Queue paper order</button><button className="rounded-md border border-border px-4 py-2" onClick={check}>Check latest candle</button></div>
    {message && <p role="status" className="text-sm">{message}</p>}
    {orders.slice(-20).reverse().map(o=><div key={o.id} className="flex items-center justify-between border-t border-border pt-2 text-sm"><span>{o.kind || "Limit"} · {o.side} {o.quantity} @ {o.limit} · {o.status} · {o.filledQuantity ?? (o.status==="Filled"?o.quantity:0)} filled{o.lastIssue && <span className="block text-loss">{o.lastIssue}</span>}</span>{o.status === "Pending" && <button onClick={()=>cancel(o.id)} className="text-muted-foreground">Cancel</button>}</div>)}
  </section>;
}
