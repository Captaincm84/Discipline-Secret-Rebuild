import { readDailyReports } from '../server/daily-reports.mjs';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method!=='GET') { res.setHeader('Allow','GET'); return res.status(405).json({error:'Method not allowed.'}); }
  try {
    const rows=await readDailyReports();
    res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=60');
    return res.status(200).json({rows});
  } catch { return res.status(503).json({error:'Daily reports are unavailable. Check the Supabase report setup.'}); }
}
