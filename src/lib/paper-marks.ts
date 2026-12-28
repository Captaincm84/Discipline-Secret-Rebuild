import { useEffect, useMemo, useState } from "react";
import type { PaperLedger } from "./paper-ledger";
import { paperPnl } from "./paper-pnl";
import { loadMt5PaperMarket, mt5PaperSymbols } from "./mt5-paper-market";

const liveSymbols = new Set<string>(["BTCUSDT", "ETHUSDT", "SOLUSDT", ...mt5PaperSymbols]);
const cryptoSymbols = new Set(["BTCUSDT", "ETHUSDT", "SOLUSDT"]);
export function usePaperMarks(ledgers: Record<string, PaperLedger> | undefined) {
  const symbols = [...new Set(Object.entries(ledgers || {}).filter(([, l]) => Math.abs(l.units) > 1e-10)
    .map(([key]) => key.slice(key.indexOf(":") + 1)).filter(symbol => liveSymbols.has(symbol)))].sort().join(",");
  const [quotes, setQuotes] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!symbols) return;
    const controller = new AbortController();
    const refresh = async () => {
      await Promise.all(symbols.split(",").map(async symbol => {
        try {
          if (!cryptoSymbols.has(symbol)) {
            const market=await loadMt5PaperMarket(symbol,"1h",controller.signal);
            if (!controller.signal.aborted) setQuotes(current=>({...current,[symbol]:market.price ?? 0}));
            return;
          }
          const response = await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${symbol}`, { signal: controller.signal });
          if (!response.ok) return;
          const price = Number((await response.json()).price);
          if (!controller.signal.aborted && Number.isFinite(price) && price > 0) setQuotes(current => ({ ...current, [symbol]: price }));
        } catch { if (!controller.signal.aborted && !cryptoSymbols.has(symbol)) setQuotes(current=>({...current,[symbol]:0})); }
      }));
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), symbols.split(",").some(s=>!cryptoSymbols.has(s)) ? 30000 : 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [symbols]);
  return useMemo(() => {
    const positions = Object.entries(ledgers || {}).map(([key, ledger]) => {
      const symbol = key.slice(key.indexOf(":") + 1);
      const mark = quotes[symbol] || ledger.fills.at(-1)?.price || 0;
      const pnl = mark > 0 ? paperPnl(ledger, mark) : { realized: 0, unrealized: 0, averageEntry: 0 };
      return { key, symbol, ledger, mark, isLive:Boolean(quotes[symbol]), ...pnl };
    });
    return { positions, realized: positions.reduce((sum, p) => sum + p.realized, 0),
      unrealized: positions.reduce((sum, p) => sum + p.unrealized, 0) };
  }, [ledgers, quotes]);
}
