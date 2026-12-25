import { fetchFedNews } from '../server/fed-news.mjs';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method!=='GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  try {
    const items=await fetchFedNews();
    res.setHeader('Cache-Control','public, s-maxage=900, stale-while-revalidate=300');
    return res.status(200).json({items,checkedAt:new Date().toISOString()});
  } catch { return res.status(502).json({error:'Federal Reserve feed unavailable.'}); }
}
