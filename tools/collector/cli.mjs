import { parseArgs } from 'node:util';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { openCandleStore } from './candle-store.mjs';
import { collectOnce, symbols, intervals } from './binance-feed.mjs';

const {values,positionals}=parseArgs({allowPositionals:true,options:{
  db:{type:'string',default:'.market-data/candles.sqlite'}, symbols:{type:'string',default:'BTCUSDT,ETHUSDT,SOLUSDT'},
  interval:{type:'string',default:'1h'}, every:{type:'string',default:'300'}, output:{type:'string'},
}});
const command=positionals[0] || 'status', selected=values.symbols.split(',').map(s=>s.trim().toUpperCase());
const seconds=Number(values.every);
if (!['once','run','status','export'].includes(command) || selected.some(s=>!symbols.includes(s)) || !intervals.includes(values.interval) || !Number.isInteger(seconds) || seconds<60) {
  console.error('Use once|run|status|export, supported symbols, interval 15m|1h|4h|1d and --every at least 60 seconds.'); process.exit(1);
}
const path=resolve(values.db); mkdirSync(dirname(path),{recursive:true});
const store=openCandleStore(path);
function csv() {
  const lines=['symbol,time,open,high,low,close,volume'];
  for (const symbol of selected) for (const c of store.candles(symbol,values.interval))
    lines.push([symbol,new Date(c.open_time).toISOString(),c.open,c.high,c.low,c.close,c.volume].join(','));
  return lines.join('\n')+'\n';
}
try {
  if (command==='status') console.log(JSON.stringify({database:path,series:store.status(),recentRuns:store.runs()},null,2));
  if (command==='export') {
    const output=csv();
    if (values.output) { const file=resolve(values.output); mkdirSync(dirname(file),{recursive:true}); writeFileSync(file,output,{flag:'wx'}); console.error(`Exported ${file}`); }
    else process.stdout.write(output);
  }
  if (command==='once') {
    const result=await collectOnce(store,selected,values.interval); console.log(JSON.stringify(result,null,2));
    if (result.some(r=>r.error)) process.exitCode=1;
  }
  if (command==='run') {
    let stopping=false, wake;
    const stop=()=>{stopping=true; if(wake) wake();};
    process.on('SIGINT',stop); process.on('SIGTERM',stop);
    while (!stopping) {
      console.log(JSON.stringify({time:new Date().toISOString(),results:await collectOnce(store,selected,values.interval)}));
      if (!stopping) await new Promise(resolve=>{ const timer=setTimeout(()=>{wake=undefined;resolve();},seconds*1000); wake=()=>{clearTimeout(timer);wake=undefined;resolve();}; });
    }
    process.off('SIGINT',stop); process.off('SIGTERM',stop);
  }
} finally { store.close(); }
