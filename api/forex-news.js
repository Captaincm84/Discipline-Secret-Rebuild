const feeds = [
  'https://www.federalreserve.gov/feeds/press_all.xml',
  'https://www.bls.gov/feed/news_release/rss.xml',
  'https://www.bea.gov/news/blog/rss.xml'
];
export default async function handler(req, res) {
  const range = ['1d', '7d', '30d'].includes(req.query.range) ? req.query.range : '7d';
  const endpoint = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
  endpoint.search = new URLSearchParams({query:'(forex OR "foreign exchange" OR "currency markets" OR "dollar index")',mode:'ArtList',format:'json',maxrecords:'250',sort:'DateDesc',timespan:range});
  try {
    const response = await fetch(endpoint, {signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error('Unavailable');
    const data = await response.json();
    if (!data.articles?.length) throw new Error('Empty');
    res.setHeader('Cache-Control','s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({articles:data.articles, source:'GDELT'});
  } catch {
    const results = await Promise.allSettled(feeds.map(async url => {
      const response = await fetch(url, {signal: AbortSignal.timeout(7000)});
      if (!response.ok) throw new Error('Unavailable');
      return {url, xml:await response.text()};
    }));
    const available = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    if (!available.length) return res.status(503).json({error:'News providers temporarily unavailable.'});
    res.setHeader('Cache-Control','s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({feeds:available, source:'Economic releases'});
  }
}
