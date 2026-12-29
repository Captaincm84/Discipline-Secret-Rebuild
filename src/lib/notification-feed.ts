import type {AccountNotice} from './account-notices';
export function isTradingNotice(title:string) {return !/task reminder|sample journal/i.test(title)&&/overtrading|qty\s*exceed|quantity|high losses|market event|trade alert/i.test(title);}
export function noticeTime(date:string,time='') {
 const match=time.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
 let stamp=date+'T00:00:00';
 if(time&&!match)return 0;
 if(match){let hour=Number(match[1]);if(Number(match[2])>59||Number(match[3]||0)>59||hour>23||match[4]&&(hour<1||hour>12))return 0;if(match[4])hour=hour%12+(match[4].toUpperCase()==='PM'?12:0);stamp=date+`T${String(hour).padStart(2,'0')}:${match[2]}:${match[3]||'00'}`;}
 const parsed=Date.parse(stamp);return Number.isFinite(parsed)?parsed:0;
}
export function recentTradingNotices(items:AccountNotice[],scope:string) {
 const unique=new Map<string,AccountNotice>();
 for(const item of items){if(item.scope!==scope||item.id.startsWith('sample')||!isTradingNotice(item.title))continue;const old=unique.get(item.id);if(!old||(item.at||0)>(old.at||0))unique.set(item.id,item);}
 return [...unique.values()].sort((a,b)=>(b.at||noticeTime(b.ago))-(a.at||noticeTime(a.ago))).slice(0,5);
}
export type TimedTask={id:string;title:string;date:string;time?:string;done:boolean};
export function tasksDueNow(tasks:TimedTask[],now=Date.now()) {
 return tasks.filter(task=>{if(task.done||!task.time)return false;const due=noticeTime(task.date,task.time);return due>0&&now>=due&&now-due<60000;});
}
