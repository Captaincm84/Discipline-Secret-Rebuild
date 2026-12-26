import { parseMarketRows } from "./market-csv.ts";

export type Candle = { time: string; open: number; high: number; low: number; close: number; volume: number };
export type ScanResult = { symbol: string; close: number; ema: number; rsi: number; atr: number; relativeVolume: number; score: number };

export function parseMarketCsv(input: string): Map<string, Candle[]> {
  const lines = parseMarketRows(input);
  const headers = (lines.shift() || []).map(s => s.trim().toLowerCase());
  const required = ["symbol", "time", "open", "high", "low", "close", "volume"];
  if (required.some(h => !headers.includes(h))) throw Error("CSV needs symbol,time,open,high,low,close,volume columns.");
  if (!lines.length || lines.length > 100000) throw Error("Provide 1 to 100,000 candle rows.");
  const groups = new Map<string, Candle[]>();
  lines.forEach((cells, index) => {
    const get = (h: string) => cells[headers.indexOf(h)] || "";
    const symbol = get("symbol").toUpperCase(), time = get("time");
    const [open, high, low, close, volume] = required.slice(2).map(h => {
      const value=get(h);
      return value?Number(/^[+-]?\d+,\d+$/.test(value)?value.replace(",","."):value):NaN;
    });
    if (!symbol || !Number.isFinite(Date.parse(time)) || ![open, high, low, close, volume].every(Number.isFinite) || low <= 0 || high < Math.max(open, close) || low > Math.min(open, close) || volume < 0)
      throw Error(`Invalid candle on row ${index + 2}.`);
    const rows = groups.get(symbol) || [];
    rows.push({ time, open, high, low, close, volume });
    groups.set(symbol, rows);
  });
  for (const rows of groups.values()) {
    rows.sort((a,b) => Date.parse(a.time) - Date.parse(b.time));
    if (rows.some((c,i) => i > 0 && Date.parse(c.time) === Date.parse(rows[i-1].time))) throw Error("Duplicate candle timestamp for a symbol.");
  }
  return groups;
}

export function scanCandles(symbol: string, rows: Candle[]): ScanResult | null {
  if (rows.length < 21) return null;
  const closes = rows.map(c => c.close), close = closes[closes.length - 1];
  let ema = closes[0];
  for (const price of closes.slice(1)) ema += (2 / 21) * (price - ema);
  let gain = 0, loss = 0, ranges = 0;
  for (let i = rows.length - 14; i < rows.length; i++) {
    const delta = closes[i] - closes[i-1];
    gain += Math.max(delta, 0); loss += Math.max(-delta, 0);
    ranges += Math.max(rows[i].high - rows[i].low, Math.abs(rows[i].high - closes[i-1]), Math.abs(rows[i].low - closes[i-1]));
  }
  const rsi = loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
  const averageVolume = rows.slice(-21,-1).reduce((sum,c) => sum + c.volume, 0) / 20;
  const relativeVolume = averageVolume ? rows[rows.length-1].volume / averageVolume : 0;
  const score = Math.round(Math.min(40, Math.max(0, 20 + 100 * (close / ema - 1))) + Math.min(30, Math.max(0, rsi * 0.3)) + Math.min(30, relativeVolume * 15));
  return { symbol, close, ema, rsi, atr: ranges / 14, relativeVolume, score };
}

// Synthetic prices for exploring the scanner without a market data connection.
export function sampleMarketCsv(): string {
  const lines = ["symbol,time,open,high,low,close,volume"];
  for (const [symbol, base, step] of [["DEMO_A",100,0.45],["DEMO_B",180,-0.25],["DEMO_C",75,0.12]] as const) {
    for (let i=0; i<30; i++) {
      const open = base + i * step, close = open + Math.sin(i * 0.8) * 0.3 + step / 2;
      lines.push([symbol, new Date(Date.UTC(2026,0,i+1)).toISOString(), open.toFixed(2), (Math.max(open,close)+0.6).toFixed(2), (Math.min(open,close)-0.6).toFixed(2), close.toFixed(2), 1000+i*12].join(","));
    }
  }
  return lines.join("\n");
}
