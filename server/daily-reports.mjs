export async function readDailyReports(fetcher=fetch,env=process.env) {
  const base=env.VITE_SUPABASE_URL, key=env.VITE_SUPABASE_ANON_KEY;
  if (!base || !key) throw Error('Daily reports unavailable.');
  const url=new URL('/rest/v1/smm_daily_market_reports',base);
  url.search=new URLSearchParams({select:'report_day,symbol,interval_name,candle_count,missing_count,latest_open_time,status',order:'report_day.desc,symbol.asc,interval_name.asc',limit:'84'}).toString();
  const response=await fetcher(url,{headers:{apikey:key},signal:AbortSignal.timeout(5000)});
  if (!response.ok) throw Error('Daily reports unavailable.');
  const rows=await response.json();
  if (!Array.isArray(rows)) throw Error('Invalid reports.');
  return rows;
}
