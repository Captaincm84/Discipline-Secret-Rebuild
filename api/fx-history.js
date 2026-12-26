import { fetchEcbHistory } from '../server/ecb-rates.mjs';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method!=='GET') {
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'Method not allowed.'});
  }
  try {
    const history=await fetchEcbHistory();
    res.setHeader('Cache-Control','public, s-maxage=3600, stale-while-revalidate=600');
    return res.status(200).json({history});
  } catch {
    return res.status(502).json({error:'Historical ECB rates unavailable.'});
  }
}
