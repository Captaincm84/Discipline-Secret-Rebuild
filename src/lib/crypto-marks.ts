import { cryptoSymbols } from "./crypto-market-data.ts";
import type { PortfolioMark } from "./portfolio-limits.ts";

export async function fetchCryptoMarks(symbols: string[], signal?: AbortSignal): Promise<Record<string,PortfolioMark>> {
  const supported=[...new Set(symbols)].filter((s): s is typeof cryptoSymbols[number]=>cryptoSymbols.some(x=>x===s));
  if (!supported.length) return {};
  const url=new URL("https://data-api.binance.vision/api/v3/ticker/price");
  url.searchParams.set("symbols",JSON.stringify(supported));
  const response=await fetch(url,{signal});
  if (!response.ok) throw Error(`Binance prices unavailable (${response.status}).`);
  const data: unknown=await response.json();
  if (!Array.isArray(data)) throw Error("Unexpected Binance price response.");
  const asOf=new Date().toISOString(), marks: Record<string,PortfolioMark>={};
  for (const symbol of supported) {
    const row=data.find(r=>r && r.symbol===symbol), price=Number(row?.price);
    if (!Number.isFinite(price) || price<=0) throw Error(`Missing price for ${symbol}.`);
    marks[symbol]={price,quoteToAccount:1,asOf};
  }
  return marks;
}
