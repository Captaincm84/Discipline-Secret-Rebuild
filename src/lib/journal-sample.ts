import {fixedSampleDay,SAMPLE_DATE,SAMPLE_IDS} from "./journal-sample-data.ts";
import type {JournalStoreData} from "./journal-store";
export const journalSampleTrades=fixedSampleDay().rows;
export const journalSampleDay=fixedSampleDay;
export function withJournalSample(store:JournalStoreData,cleared:boolean):JournalStoreData {
 const days:JournalStoreData["days"]={};
 for(const [date,day] of Object.entries(store.days)){
  if(!day.isSample){days[date]=day;continue;}
  // Migrate only the known synthetic rows. Preserve any user-added rows and notes.
  const rows=day.rows.filter(r=>!SAMPLE_IDS.includes(r.id)&&!(r.id>=1&&r.id<=14));
  const hasNotes=day.strategy&&day.strategy!=="Liquidity sweep + candle confirmation";
  if(rows.length||hasNotes)days[date]={...day,rows,isSample:false};
 }
 if(!cleared&&!days[SAMPLE_DATE])days[SAMPLE_DATE]=fixedSampleDay();
 return {...store,samplesCleared:cleared,days};
}
