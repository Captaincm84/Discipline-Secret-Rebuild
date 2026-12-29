export const indiaDay=(time:number)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(time);
export const nextIndiaDay=(time:number)=>(Math.floor((time+19800000)/86400000)+1)*86400000-19800000;
export function isCurrentAnalysisDay(createdAt:number|string|undefined,now:number) {
 const time=typeof createdAt==="string"?Date.parse(createdAt):createdAt;
 return typeof time==="number"&&Number.isFinite(time)&&indiaDay(time)===indiaDay(now);
}
