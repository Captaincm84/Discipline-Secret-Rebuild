export function tradingDayKey(date:Date,resetTime:string) {
 const [hours,minutes]=resetTime.split(":").map(Number);
 const shifted=new Date(date);
 shifted.setMinutes(shifted.getMinutes()-hours*60-minutes);
 return `${shifted.getFullYear()}-${String(shifted.getMonth()+1).padStart(2,"0")}-${String(shifted.getDate()).padStart(2,"0")}`;
}
