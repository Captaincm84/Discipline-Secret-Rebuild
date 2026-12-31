// Quotes become available at 9 AM and 9 PM in the user's local clock.
export function quoteSchedule(now:Date){
  const date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
  const slot=now.getHours()>=21?"evening":now.getHours()>=9?"morning":null;
  return {date,slot,key:date+":"+(slot||"upcoming")};
}
