import { scanCandles, type Candle, type ScanResult } from "./market-scanner.ts";

export const cryptoSymbols = ["BTCUSDT", "ETHUSDT", "SOLUSDT"] as const;
export const marketIntervals = ["15m", "1h", "4h", "1d"] as const;
export type MarketInterval = typeof marketIntervals[number];

export async function loadCryptoSymbol(symbol: typeof cryptoSymbols[number], interval: MarketInterval, signal?: AbortSignal): Promise<Candle[]> {
  if (import.meta.env?.PROD) {
    const params=new URLSearchParams({symbol,interval});
    const response=await fetch(`/api/market-candles?${params}`,{signal});
    if (!response.ok) throw Error(`Shared market feed unavailable (${response.status}).`);
    const payload=await response.json();
    if (payload.symbol!==symbol || payload.interval!==interval) throw Error("Unexpected shared market feed response.");
    return parseBinanceCandles(payload.candles);
  }
  const url = new URL("https://data-api.binance.vision/api/v3/klines");
  url.searchParams.set("symbol", symbol); url.searchParams.set("interval", interval); url.searchParams.set("limit", "100");
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error(`Binance market data unavailable (${response.status}).`);
  return parseBinanceCandles(await response.json());
}

export function parseBinanceCandles(data: unknown, now = Date.now()): Candle[] {
  if (!Array.isArray(data)) throw Error("Unexpected Binance response.");
  return data.filter(row => Array.isArray(row) && Number(row[6]) < now).map(row => {
    const [time, open, high, low, close, volume] = row;
    const values = [open, high, low, close, volume].map(Number);
    if (!Number.isFinite(Number(time)) || !values.every(Number.isFinite) || values[2] <= 0 || values[1] < Math.max(values[0], values[3]) || values[2] > Math.min(values[0], values[3]) || values[4] < 0) throw Error("Invalid candle data.");
    return { time: new Date(Number(time)).toISOString(), open: values[0], high: values[1], low: values[2], close: values[3], volume: values[4] };
  }).sort((a,b) => Date.parse(a.time) - Date.parse(b.time));
}

export async function loadCryptoCandles(interval: MarketInterval, signal?: AbortSignal): Promise<Map<string, Candle[]>> {
  const groups = new Map<string, Candle[]>();
  for (const symbol of cryptoSymbols) {
    groups.set(symbol, await loadCryptoSymbol(symbol, interval, signal));
  }
  return groups;
}

export async function loadCryptoWatchlist(interval: MarketInterval, signal?: AbortSignal): Promise<ScanResult[]> {
  const groups = await loadCryptoCandles(interval, signal);
  const results: ScanResult[] = [];
  for (const [symbol, candles] of groups) {
    const result = scanCandles(symbol, candles);
    if (result) results.push(result);
  }
  return results.sort((a,b) => b.score - a.score);
}
