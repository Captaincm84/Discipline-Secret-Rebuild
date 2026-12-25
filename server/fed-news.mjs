import { XMLParser } from 'fast-xml-parser';

export function parseFedNews(xml) {
  const parsed=new XMLParser({ignoreAttributes:true,parseTagValue:false}).parse(xml);
  const raw=parsed?.rss?.channel?.item;
  if (!raw) throw Error('Unexpected Federal Reserve feed.');
  return (Array.isArray(raw)?raw:[raw]).flatMap(item=>{
    try {
      const link=new URL(item.link), date=Date.parse(item.pubDate);
      if (link.protocol!=='https:' || link.hostname!=='www.federalreserve.gov' || !Number.isFinite(date) || typeof item.title!=='string') return [];
      return [{title:item.title.trim().slice(0,240),url:link.href,publishedAt:new Date(date).toISOString(),source:'Federal Reserve'}];
    } catch { return []; }
  }).slice(0,20);
}

export async function fetchFedNews(fetcher=fetch) {
  const response=await fetcher('https://www.federalreserve.gov/feeds/press_monetary.xml',{signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('Federal Reserve feed unavailable.');
  return parseFedNews(await response.text());
}
