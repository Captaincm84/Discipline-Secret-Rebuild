import test from "node:test";
import assert from "node:assert/strict";
import {quoteSchedule} from "../src/lib/quote-schedule.ts";
test("local quote slots open at 9 AM and 9 PM and reset on a new day",()=>{
 const at=(hour,minute=0)=>new Date(2026,11,31,hour,minute);
 assert.equal(quoteSchedule(at(8,59)).slot,null);
 assert.equal(quoteSchedule(at(9)).slot,"morning");
 assert.equal(quoteSchedule(at(20,59)).slot,"morning");
 assert.equal(quoteSchedule(at(21)).slot,"evening");
 assert.notEqual(quoteSchedule(at(9)).key,quoteSchedule(at(21)).key);
 assert.deepEqual(quoteSchedule(new Date(2027,0,1,0)),{date:"2027-01-01",slot:null,key:"2027-01-01:upcoming"});
 assert.equal(quoteSchedule(new Date(2027,0,1,9)).key,"2027-01-01:morning");
});
