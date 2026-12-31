import {fixedSampleDay,sampleTrade} from "./journal-sample-data.ts";
import type {JournalStoreData,JournalTrade} from "./journal-store";

export const DEMO_DATE="2026-12-28";
export const DEMO_MONTH="2026-12";
export function createDemoJournal():JournalStoreData {
 const days:JournalStoreData["days"]={};
 for(const month of [10,11,12]) {
  const dates=Array.from({length:28},(_,i)=>i+1).filter(day=>![0,6].includes(new Date(2026,month-1,day).getDay())).slice(-12);
  dates.forEach((day,index)=>{
   const date=`2026-${month}-${String(day).padStart(2,"0")}`;
   const redWeekday=1+(month*7+3)%5;
   const losing=new Date(2026,month-1,day).getDay()===redWeekday||index%7===0;
   const profits=losing?[-18,12,-24]:[32+index%4*5,-12-index%3*2,24+index%5*3];
   // The opening demo day models controlled trades; other days retain realistic losses.
   if(date===DEMO_DATE)profits[1]=14;
   const rows:JournalTrade[]=profits.map((profit,i)=>{
    const side=i===1?"Sell":"Buy",entry=2630+index*2+i,qty=[.05,.03,.08][i],sign=side==="Buy"?1:-1;
    return {id:month*10000+day*10+i,side,symbol:"XAUUSD",time:["09:30 AM","02:00 PM","08:00 PM"][i],exitTime:["10:15 AM","02:45 PM","08:50 PM"][i],
     qty:String(qty),entry:entry.toFixed(2),exitPrice:(entry+sign*profit/(qty*100)).toFixed(2),sl:(entry-sign*6).toFixed(2),tp:(entry+sign*12).toFixed(2),
     session:["Tokyo","London","New York"][i],profit,reason:["Candlestick","LQ Sweep","Pullback"][i],confirmation:["Candle close","Retest confirmed","HTF trend"][i],correction:profit<0?"Poor Entry":"None",exit:"Manual Exit"};
   });
   if(date===DEMO_DATE){days[date]=fixedSampleDay();return;}
   // Append hint examples without changing the original trades or the day’s net result.
   rows.push(...([["21:00",7,.05],["21:04",-3,.08],["21:10",-2,.08],["21:13",-4,.10],["21:25",1,.05],["21:40",.5,.05],["21:55",.5,.05]] as const).map(([time,pnl,qty],i)=>sampleTrade(month*100000+day*100+i,time,pnl,qty,"New York")));
   days[date]={rows,strategy:index%2?"Liquidity sweep + confirmation":"Trend pullback",selectedRules:[],selectedMistakes:[],initialBalance:"5000",isSample:true};
  });
 }
 return {days,samplesCleared:false};
}
