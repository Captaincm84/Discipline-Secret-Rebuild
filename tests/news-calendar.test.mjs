import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFedNews, fetchFedNews } from '../server/fed-news.mjs';
import { parseCalendarIcs } from '../src/lib/calendar-ics.ts';

test('Fed RSS retains dated official links and surfaces unavailable feeds',async()=>{
  const xml='<rss><channel><item><title>Policy update</title><link>https://www.federalreserve.gov/news/a</link><pubDate>Wed, 9 Dec 2026 19:00:00 GMT</pubDate></item><item><title>Other</title><link>https://example.com</link><pubDate>Wed, 9 Dec 2026 19:00:00 GMT</pubDate></item></channel></rss>';
  assert.equal(parseFedNews(xml).length,1);
  assert.equal(parseFedNews(xml)[0].publishedAt,'2026-12-09T19:00:00.000Z');
  await assert.rejects(fetchFedNews(async()=>({ok:false})));
});

test('calendar import preserves UTC and skips ambiguous or recurring events',()=>{
  const ics=['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:1','DTSTART:20270115T133000Z','SUMMARY:Employment release','END:VEVENT',
    'BEGIN:VEVENT','UID:2','DTSTART:20270116T133000','SUMMARY:Floating','END:VEVENT',
    'BEGIN:VEVENT','UID:3','DTSTART:20270117T133000Z','RRULE:FREQ=DAILY','SUMMARY:Recurring','END:VEVENT','END:VCALENDAR'].join('\r\n');
  const result=parseCalendarIcs(ics,'High');
  assert.equal(result.events.length,1); assert.equal(result.skipped,2);
  assert.equal(result.events[0].time,'2027-01-15T13:30:00.000Z');
  assert.equal(result.events[0].impact,'High');
});
