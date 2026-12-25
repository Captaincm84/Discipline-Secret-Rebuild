import { sharedCandles } from '../server/market-candles.mjs';
import { symbols, intervals } from '../tools/collector/binance-feed.mjs';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method!=='GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  const {symbol,interval}=req.query;
  if (typeof symbol!=='string' || typeof interval!=='string' || !symbols.includes(symbol) || !intervals.includes(interval)) return res.status(400).json({error:'Unsupported symbol or interval.'});
  try {
    const data=await sharedCandles(symbol,interval);
    res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=120');
    return res.status(200).json(data);
  } catch { return res.status(502).json({error:'Public market feed is temporarily unavailable.'}); }
}
