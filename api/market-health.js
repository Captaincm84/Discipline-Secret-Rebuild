import { marketHealth } from '../server/market-health.mjs';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method!=='GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  const data=await marketHealth();
  res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=30');
  return res.status(200).json(data);
}
