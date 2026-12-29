export const TRACKER_TRIAL_MS=5*24*60*60*1000;
export const TRACKER_FIELDS=["tasks","habits","water","exercise","exerciseActivities","dailyStrategies"] as const;
export type TrackerAccess={allowed:boolean;paid:boolean;startedAt:string|null;expiresAt:string|null;serverNow:string;trialDays:number};
export function localTrackerAccess(startedAt:string|null,paid:boolean,now=Date.now()):TrackerAccess {
 const started=startedAt?Date.parse(startedAt):NaN,expires=started+TRACKER_TRIAL_MS;
 return {allowed:paid||Number.isFinite(expires)&&now<expires,paid,startedAt:Number.isFinite(started)?startedAt:null,expiresAt:Number.isFinite(expires)?new Date(expires).toISOString():null,serverNow:new Date(now).toISOString(),trialDays:5};
}
export function trackerAllowedAt(access:TrackerAccess,serverNow:number) {
 return access.allowed&&(access.paid||Boolean(access.expiresAt&&serverNow<Date.parse(access.expiresAt)));
}
export function withoutTrackerChanges<T extends Record<string,unknown>>(patch:T):Partial<T> {
 return Object.fromEntries(Object.entries(patch).filter(([field])=>!(TRACKER_FIELDS as readonly string[]).includes(field))) as Partial<T>;
}
export function hasTrackerChanges(patch:object) {return TRACKER_FIELDS.some(field=>Object.prototype.hasOwnProperty.call(patch,field));}
