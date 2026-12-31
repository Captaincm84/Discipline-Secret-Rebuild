import type {JournalDayData,JournalTrade} from "./journal-store";
export const SAMPLE_DATE="2026-12-28";
export const SAMPLE_IDS=Array.from({length:10},(_,i)=>122800+i);
export function sampleTrade(id:number,time:string,profit:number,quantity:number,session="Tokyo"):JournalTrade {
 const side=id%2?"Sell":"Buy",entry=2630+id%7,sign=side==="Buy"?1:-1;
 const [hour,minute]=time.split(":").map(Number),end=hour*60+minute+2;
 const clock=(n:number)=>`${String(Math.floor(n/60)%12||12).padStart(2,"0")}:${String(n%60).padStart(2,"0")} ${n>=720?"PM":"AM"}`;
 return {id,side,symbol:"XAUUSD",time:clock(hour*60+minute),exitTime:clock(end),qty:String(quantity),entry:entry.toFixed(2),exitPrice:(entry+sign*profit/(quantity*100)).toFixed(2),sl:(entry-sign*6).toFixed(2),tp:(entry+sign*12).toFixed(2),session,profit,reason:["Candlestick","LQ Sweep","Pullback"][id%3],confirmation:["Candle close","Retest confirmed","HTF trend"][id%3],correction:profit<0?"Poor Entry":"None",exit:"Manual Exit"};
}
export function fixedSampleDay():JournalDayData {
 const data:[string,number,number,string][]=[
  ["09:30",60,.05,"Tokyo"],["09:36",-6,.08,"Tokyo"], // Quick Trade + Exceed
  ["09:42",-4,.08,"Tokyo"], // Loss Recovery + third trade
  ["09:45",-9,.10,"Tokyo"], // Revenge + Exceed
  ["09:57",45,.06,"Tokyo"],["10:12",36,.06,"Tokyo"],
  ["14:00",42,.04,"London"],["14:06",-5,.07,"London"],
  ["14:13",30,.04,"London"],["20:00",48,.05,"New York"]
 ];
 return {rows:data.map(([time,pnl,qty,session],i)=>sampleTrade(SAMPLE_IDS[i],time,pnl,qty,session)),strategy:"Liquidity sweep + candle confirmation",selectedRules:[],selectedMistakes:[],initialBalance:"5000",isSample:true};
}
