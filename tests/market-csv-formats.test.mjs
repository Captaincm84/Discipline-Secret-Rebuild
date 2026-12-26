import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarketCsv } from '../src/lib/market-scanner.ts';
import { readMarketCsvFile } from '../src/lib/market-csv.ts';

test('market CSV accepts quoted, semicolon, tab and Excel headers',()=>{
  const samples=[
    '\uFEFF"symbol","time","open","high","low","close","volume"\r\n"EURUSD","2026-01-01T00:00:00Z","1.1","1.2","1.0","1.15","10"',
    'sep=;\r\nsymbol;time;open;high;low;close;volume\r\nEURUSD;2026-01-01T00:00:00Z;1,1;1,2;1,0;1,15;10',
    'symbol\ttime\topen\thigh\tlow\tclose\tvolume\nEURUSD\t2026-01-01T00:00:00Z\t1.1\t1.2\t1.0\t1.15\t10',
    '"symbol,time,open,high,low,close,volume"\n"EURUSD,2026-01-01T00:00:00Z,1.1,1.2,1.0,1.15,10"'
  ];
  for (const csv of samples) assert.equal(parseMarketCsv(csv).get('EURUSD')[0].close,1.15);
  assert.throws(()=>parseMarketCsv('wrong,header\n1,2'),/CSV needs/);
});

test('market file reader decodes UTF-16 spreadsheet exports',async()=>{
  const text='symbol;time;open;high;low;close;volume\nEURUSD;2026-01-01T00:00:00Z;1;2;1;2;10';
  const bytes=Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from(text,'utf16le')]);
  const decoded=await readMarketCsvFile({arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});
  assert.equal(parseMarketCsv(decoded).get('EURUSD')[0].close,2);
});
