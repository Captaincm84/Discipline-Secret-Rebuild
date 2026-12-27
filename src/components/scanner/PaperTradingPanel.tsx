import { useState } from "react";
import { useAccountWorkspace } from "@/lib/account-workspace";
import { applyPaperFill, createPaperLedger } from "@/lib/paper-ledger";
import { checkPaperLimits, defaultPaperLimits, validatePaperLimits } from "@/lib/paper-limits";
import { defaultPortfolioLimits, checkPortfolioBuy } from "@/lib/portfolio-limits";
import { paperJournalCsv } from "@/lib/paper-journal";
import { paperPnl } from "@/lib/paper-pnl";
import { withPaperCosts } from "@/lib/paper-costs";
import type { Candle } from "@/lib/market-scanner";
import { PaperCostInputs, initialPaperCostFields, paperCostsFromFields } from "./PaperCostInputs";

const field = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm";

export function PaperTradingPanel({ symbol, candles }: { symbol: string; candles: Candle[] }) {
  const { data, update } = useAccountWorkspace();
  const ledger = data.paperLedgers?.[symbol] || createPaperLedger(10000);
  const last = candles.at(-1)!;
  const pnl = paperPnl(ledger, last.close);
  const [quantity, setQuantity] = useState("1");
  const [costs, setCosts] = useState(initialPaperCostFields);
  const [journalSide, setJournalSide] = useState<"All" | "Buy" | "Sell">("All");
  const [message, setMessage] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const fills = ledger.fills.filter(fill => journalSide === "All" || fill.side === journalSide);

  function trade(side: "Buy" | "Sell") {
    try {
      if (!Number.isFinite(Number(quantity)) || Number(quantity) <= 0) throw Error("Enter a quantity greater than zero.");
      if (ledger.fills.length >= 1000) throw Error("Journal limit reached. Export and reset the simulation before adding fills.");
      const fill = withPaperCosts({ side, quantity: Number(quantity), price: last.close, time: last.time, kind: "Manual", model: "Close" }, paperCostsFromFields(costs));
      const next = applyPaperFill(ledger, fill);
      checkPaperLimits(ledger, fill, 10000, data.paperLimits || defaultPaperLimits);
      if (side === "Buy") checkPortfolioBuy(symbol, fill, { ...data.paperLedgers, [symbol]: ledger }, data.portfolioLimits || defaultPortfolioLimits);
      update({ paperLedgers: { ...data.paperLedgers, [symbol]: next } });
      setMessage(`${side} simulated at ${last.close.toLocaleString(undefined, { maximumFractionDigits: 6 })}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not place paper trade."); }
  }
  function exportJournal() {
    const url = URL.createObjectURL(new Blob([paperJournalCsv(symbol, fills)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `paper-journal-${symbol}.csv`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function reset() {
    if (!confirmReset) { setConfirmReset(true); return; }
    update({ paperLedgers: { ...data.paperLedgers, [symbol]: createPaperLedger(10000) } });
    setConfirmReset(false); setMessage("Paper simulation reset.");
  }

  return <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
    <header className="border-b border-border bg-muted/30 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Simulation only</p><h2 className="mt-1 text-lg font-semibold">Paper Trading · {symbol}</h2></div>
        <span className="rounded-full border border-border px-2.5 py-1 text-xs">Last close</span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{last.close.toLocaleString(undefined, { maximumFractionDigits: 6 })}</p>
      <p className="text-xs text-muted-foreground">Fill reference · {new Date(last.time).toLocaleString()}</p>
    </header>
    <div className="space-y-4 p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-2">
        {[["Cash", ledger.cash], ["Units", ledger.units], ["Equity", ledger.cash + ledger.units * last.close], ["Realized P&L", pnl.realized]].map(([label, value]) =>
          <div key={String(label)} className="rounded-xl border border-border bg-background/60 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 truncate text-sm font-semibold tabular-nums">{typeof value === "number" ? value.toLocaleString(undefined, { maximumFractionDigits: 6 }) : value}</p></div>)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm font-medium">Quantity<input aria-label="Paper trading quantity" className={`${field} mt-1`} type="number" min="0" step="any" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
        <button className="rounded-xl bg-profit px-4 py-3 font-semibold text-white shadow-sm transition hover:brightness-110" onClick={() => trade("Buy")}>Buy · Paper</button>
        <button className="rounded-xl bg-loss px-4 py-3 font-semibold text-white shadow-sm transition hover:brightness-110" onClick={() => trade("Sell")}>Sell · Paper</button>
      </div>
      <p role="status" className="min-h-5 text-xs text-muted-foreground">{message || "Orders use the selected symbol’s latest loaded close. No real orders are sent."}</p>
      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">Costs and risk limits</summary>
        <div className="mt-3 space-y-3"><PaperCostInputs value={costs} onChange={setCosts} />
          <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground"><span>Unrealized P&L</span><span className="text-right tabular-nums">{pnl.unrealized.toFixed(4)}</span><span>Average entry</span><span className="text-right tabular-nums">{pnl.averageEntry.toFixed(4)}</span></div>
          <label className="block text-sm">Max exposure %<input className={`${field} mt-1`} type="number" min="1" max="100" defaultValue={(data.paperLimits || defaultPaperLimits).maxExposurePercent} onBlur={e => { try { const next = { ...(data.paperLimits || defaultPaperLimits), maxExposurePercent: Number(e.target.value) }; validatePaperLimits(next); update({ paperLimits: next }); } catch (error) { setMessage(error instanceof Error ? error.message : "Invalid exposure limit."); } }} /></label>
          <label className="block text-sm">Max loss % of initial capital<input className={`${field} mt-1`} type="number" min="0.1" max="100" defaultValue={(data.paperLimits || defaultPaperLimits).maxLossPercent} onBlur={e => { try { const next = { ...(data.paperLimits || defaultPaperLimits), maxLossPercent: Number(e.target.value) }; validatePaperLimits(next); update({ paperLimits: next }); } catch (error) { setMessage(error instanceof Error ? error.message : "Invalid loss limit."); } }} /></label>
        </div>
      </details>
      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">Trade journal <span className="text-muted-foreground">· {fills.length}</span></summary>
        <div className="mt-3 flex flex-wrap items-center gap-2"><select aria-label="Journal filter" className={`${field} w-auto`} value={journalSide} onChange={e => setJournalSide(e.target.value as "All" | "Buy" | "Sell")}><option>All</option><option>Buy</option><option>Sell</option></select><button className="rounded-lg border border-border px-3 py-2 text-sm" onClick={exportJournal}>Export CSV</button><button className="rounded-lg border border-border px-3 py-2 text-sm text-loss" onClick={reset}>{confirmReset ? "Confirm reset" : "Reset"}</button>{confirmReset && <button className="rounded-lg border border-border px-3 py-2 text-sm" onClick={() => setConfirmReset(false)}>Cancel</button>}</div>
        <div className="mt-2 max-h-52 space-y-2 overflow-y-auto">{[...fills].reverse().slice(0, 20).map((fill, index) => <div key={`${fill.time}-${index}`} className="flex justify-between gap-3 border-t border-border pt-2 text-xs"><span>{fill.side} · {fill.quantity} @ {fill.price}</span><span className="text-muted-foreground">{new Date(fill.time).toLocaleString()}</span></div>)}{!fills.length && <p className="pt-2 text-xs text-muted-foreground">No fills for this filter.</p>}</div>
      </details>
    </div>
  </section>;
}
