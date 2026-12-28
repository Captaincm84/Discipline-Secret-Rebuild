import { emptyJournalDay, localDateKey, type JournalDayData, type JournalStoreData, type JournalTrade } from "./journal-store";

export const journalSampleTrades: JournalTrade[] = [
  ["Sell","05:38 AM","0.08","2636.12","2639.50","2630.00",-19.52,"Manual Exit"],
  ["Buy","05:53 AM","0.05","2634.98","2638.00","2630.00",-9.80,"Stop Loss Hit"],
  ["Sell","06:30 AM","0.10","2637.45","2641.00","2631.00",-37.50,"Manual Exit"],
  ["Buy","06:31 AM","0.10","2631.70","2628.00","2638.00",5.40,"Manual Exit"],
  ["Sell","06:38 AM","0.10","2634.20","2638.00","2628.00",-49.40,"Manual Exit"],
  ["Sell","06:50 AM","0.03","2632.10","2634.50","2629.00",-1.74,"Manual Exit"],
  ["Buy","07:14 AM","0.05","2630.15","2626.00","2637.00",34.20,"Manual Exit"],
  ["Sell","07:17 AM","0.05","2633.65","2636.50","2628.00",-11.25,"Stop Loss Hit"],
  ["Buy","07:18 AM","0.05","2631.65","2628.50","2636.00",4.90,"Manual Exit"],
  ["Buy","07:24 AM","0.05","2631.10","2629.00","2635.50",-13.40,"Manual Exit"],
  ["Sell","07:25 AM","0.05","2630.85","2632.50","2627.50",-12.70,"Manual Exit"],
  ["Sell","07:26 AM","0.05","2631.40","2634.00","2627.00",-20.80,"Stop Loss Hit"],
  ["Sell","07:32 AM","0.05","2630.00","2633.50","2626.00",-16.75,"Manual Exit"],
  ["Sell","07:45 AM","0.05","2629.95","2632.50","2625.50",-13.65,"Stop Loss Hit"],
].map((r, i) => ({ id: i + 1, side: r[0] as JournalTrade["side"], symbol: "XAUUSD", time: r[1] as string, qty: r[2] as string, entry: r[3] as string, exitPrice:(Number(r[3])+(r[0]==="Buy"?1:-1)*Number(r[6])/(Number(r[2])*100)).toFixed(2), sl: r[4] as string, tp: r[5] as string, session: "Tokyo", profit: r[6] as number, reason: ["Choch + FVG","Breakout","LQ Sweep","Pullback"][i%4], confirmation: ["HTF trend","Candle close","Retest confirmed"][i%3], correction: ["Early Entry","FOMO","No Confirmation","Trail SL"][i%4], exitTime: (()=>{const m=(r[1] as string).match(/(\d+):(\d+) (AM|PM)/)!;const minutes=(Number(m[1])%12+(m[3]==="PM"?12:0))*60+Number(m[2])+4+i%8;return `${String(Math.floor(minutes/60)%12||12).padStart(2,"0")}:${String(minutes%60).padStart(2,"0")} ${minutes>=720?"PM":"AM"}`;})(), exit: r[7] as string }));

export function journalSampleDay(): JournalDayData {
  return { ...emptyJournalDay(), rows: journalSampleTrades, strategy: "Liquidity sweep + candle confirmation", selectedMistakes: ["Overtrading", "Early Entries"], selectedRules: ["Focus One", "Session-Based"], initialBalance: "5000", isSample: true };
}

export function withJournalSample(store: JournalStoreData, cleared: boolean): JournalStoreData {
  if (cleared) return { ...store, samplesCleared: true, days: Object.fromEntries(Object.entries(store.days).filter(([, day]) => !day.isSample)) };
  if (Object.values(store.days).some(day => day.isSample)) return store;
  let key = "2026-11-27";
  while (store.days[key]) { const date = new Date(key + "T12:00:00"); date.setDate(date.getDate() - 1); key = localDateKey(date); }
  return { ...store, samplesCleared: false, days: { ...store.days, [key]: journalSampleDay() } };
}

