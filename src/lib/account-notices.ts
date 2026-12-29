export type AccountNotice={scope:string;id:string;title:string;sub:string;ago:string;tone:string;at?:number};
export function noticeAccountScope(userId:string,source:"manual"|"mt5",accountId:string,demo=false) {
 return JSON.stringify([userId,demo?"demo":source,source==="mt5"?accountId||"pending":"manual"]);
}
export const eventReminderKey=(scope:string)=>"smm:account-event-alerts:v2:"+encodeURIComponent(scope);
export function readAccountNotices(raw:string|null,scope:string):AccountNotice[] {
 try {const items=JSON.parse(raw||"[]");return Array.isArray(items)?items.filter((item):item is AccountNotice=>item?.scope===scope&&typeof item.id==="string"&&typeof item.title==="string"&&typeof item.sub==="string"&&typeof item.ago==="string"&&typeof item.tone==="string").slice(0,30):[];}catch{return [];}
}
