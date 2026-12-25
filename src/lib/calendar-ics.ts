import ICAL from "ical.js";
import type { MarketEvent } from "./market-events.ts";

export function parseCalendarIcs(text:string,impact:MarketEvent["impact"]) {
  if (text.length>2_000_000) throw Error("Calendar file must be under 2 MB.");
  const calendar=new ICAL.Component(ICAL.parse(text));
  if (calendar.name!=="vcalendar") throw Error("Expected an iCalendar file.");
  for (const zone of calendar.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(zone);
  const components=calendar.getAllSubcomponents("vevent");
  if (components.length>500) throw Error("Import at most 500 calendar events.");
  const events:MarketEvent[]=[]; let skipped=0;
  for (const component of components) {
    const start=component.getFirstPropertyValue("dtstart"), property=component.getFirstProperty("dtstart");
    const title=component.getFirstPropertyValue("summary"), zone=property?.getParameter("tzid");
    // All-day, floating, recurring and cancelled events need manual review.
    if (!(start instanceof ICAL.Time) || start.isDate || typeof title!=="string" || !title.trim() ||
      component.hasProperty("rrule") || component.hasProperty("recurrence-id") ||
      component.getFirstPropertyValue("status")==="CANCELLED" ||
      (!start.toString().endsWith("Z") && (typeof zone!=="string" || !ICAL.TimezoneService.has(zone)))) { skipped++; continue; }
    const date=start.toJSDate();
    if (!Number.isFinite(date.getTime())) { skipped++; continue; }
    events.push({id:"ics-"+events.length+"-"+date.getTime(),title:title.trim().slice(0,240),time:date.toISOString(),impact,kind:"Calendar"});
  }
  if (!events.length) throw Error("No timed, timezone-aware, non-recurring events found.");
  return {events,skipped};
}
