import { supabaseAuth, supabaseRest } from "./supabase";
import type { MarketInterval } from "./crypto-market-data";
import { parsePaperMarket, type MarketSnapshot } from "./mt5-paper-data";

// Quantities are underlying units, with prices quoted in USD.
export const mt5PaperSymbols = ["XAUUSD","XAGUSD","EURUSD","GBPUSD","AAPL","MSFT","TSLA"] as const;

export async function loadMt5PaperMarket(symbol: string, interval: MarketInterval, signal?: AbortSignal) {
  if (!(mt5PaperSymbols as readonly string[]).includes(symbol)) throw Error("Unsupported MT5 paper symbol.");
  const user=supabaseAuth.readSession()?.user.id;
  if (!user) throw Error("Sign in and connect MT5 to load this symbol.");
  const query=new URLSearchParams({select:`last_sync_at,market:mt5_snapshot->paper_market->${symbol}`,provider:"eq.MT5",
    user_id:"eq."+user,status:"eq.connected",order:"last_sync_at.desc.nullslast",limit:"1"});
  const rows=await supabaseRest<Array<{last_sync_at:string;market?:MarketSnapshot|null}>>("api_connections?"+query,{signal});
  const market=rows[0]?.market;
  if (!market) throw Error("No MT5 candles for this symbol. Update and connect the MT5 connector, and check your broker offers it.");
  const parsed=parsePaperMarket(market,interval);
  if (!parsed.candles.length) throw Error("The MT5 connector has no candles for this timeframe.");
  return parsed;
}
