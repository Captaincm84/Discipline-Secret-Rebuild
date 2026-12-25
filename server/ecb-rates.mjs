import { XMLParser } from 'fast-xml-parser';

export function parseEcbRates(xml) {
  const root=new XMLParser({ignoreAttributes:false,parseAttributeValue:false}).parse(xml);
  const day=root?.['gesmes:Envelope']?.Cube?.Cube;
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day['@_time'] || '')) throw Error('Unexpected ECB rates.');
  const rates={EUR:1};
  for (const item of Array.isArray(day.Cube)?day.Cube:[day.Cube]) {
    const code=item?.['@_currency'], rate=Number(item?.['@_rate']);
    if (/^[A-Z]{3}$/.test(code || '') && Number.isFinite(rate) && rate>0) rates[code]=rate;
  }
  if (Object.keys(rates).length<2) throw Error('No ECB rates.');
  return {date:day['@_time'],rates,source:'ECB reference rates'};
}

export async function fetchEcbRates(fetcher=fetch) {
  const response=await fetcher('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml',{signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('ECB reference rates unavailable.');
  return parseEcbRates(await response.text());
}
