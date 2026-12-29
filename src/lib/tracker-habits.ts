// Preserve old account records, while removing these retired choices from current tracking.
export function isActiveTrackerHabit(title:string) {
 return !["Followed Rules","Helped Someone"].includes(title);
}
