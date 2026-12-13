import assert from "node:assert/strict";
import { calendarOccurrences } from "../src/gentle-calendar.mjs";
const bill = { id:"rent", title:"Pay rent",date:"2026-01-31",repeat:"monthly" };
assert.deepEqual(calendarOccurrences([bill],"2026-02-01","2026-02-28").map(x=>x.occurrence),["2026-02-28"]);
assert.deepEqual(calendarOccurrences([{...bill,repeat:"weekly",date:"2026-10-01"}],"2026-10-01","2026-10-15").map(x=>x.occurrence),["2026-10-01","2026-10-08","2026-10-15"]);
assert.equal(calendarOccurrences([{...bill,repeat:"daily"}],"2026-01-31","2026-02-02").length,3);
assert.equal(calendarOccurrences([{...bill,repeat:"once"}],"2026-02-01","2026-02-28").length,0);
console.log("Gentle calendar recurrence tests passed");

import { brainDumpLines, importantUpcoming, occurrenceKey, GENTLE_TEMPLATES } from "../src/gentle-calendar.mjs";
assert.deepEqual(brainDumpLines("  Pay rent; Call dentist\n- Put bins out"),["Pay rent","Call dentist","Put bins out"]);
assert.equal(brainDumpLines("   ").length,0);
assert.equal(GENTLE_TEMPLATES.length>=4,true);
const upcoming=importantUpcoming([{...bill, date:"2026-10-25",important:true}],"2026-10-23",7);
assert.equal(upcoming.length,1);
assert.equal(occurrenceKey(upcoming[0]),"rent:2026-10-25");
assert.deepEqual(calendarOccurrences([bill],"bad","2026-02-28"),[]);

import { alreadyListed } from "../src/gentle-calendar.mjs";
const listed=[{ id:"a", title:"Pay rent", date:"2026-12-01", repeat:"monthly", time:"" }];
assert.equal(alreadyListed(listed,{ title:" pay rent ", date:"2026-12-01", repeat:"monthly" }),true,"A second tap on Pay rent doesn't add a copy");
assert.equal(alreadyListed(listed,{ title:"Pay rent", date:"2026-12-02", repeat:"monthly" }),false,"A different start day is a new reminder");
assert.equal(alreadyListed(listed,{ title:"Pay rent", date:"2026-12-01", repeat:"weekly" }),false,"A different repeat is a new reminder");
// Same series even when it started on a different day.
assert.equal(alreadyListed(listed,{ title:"Pay rent", date:"2027-01-01", repeat:"monthly" }),true,"Dec 1 and Jan 1 monthly Pay rent are the same series");
assert.equal(calendarOccurrences([...listed,{ id:"b", title:"Pay rent", date:"2027-01-01", repeat:"monthly" }],"2027-02-01","2027-02-28").length,2,"(why it matters: both would show in February)");
assert.equal(alreadyListed([{ id:"w", title:"Bins", date:"2026-12-07", repeat:"weekly" }],{ title:"bins", date:"2026-12-21", repeat:"weekly" }),true,"Same weekday weekly is the same series");
assert.equal(alreadyListed([{ id:"w", title:"Bins", date:"2026-12-07", repeat:"weekly" }],{ title:"Bins", date:"2026-12-08", repeat:"weekly" }),false,"A different weekday is a new reminder");
assert.equal(alreadyListed([{ id:"d", title:"Water", date:"2026-12-01", repeat:"daily" }],{ title:"Water", date:"2026-12-09", repeat:"daily" }),true,"Two daily copies are the same series");
// Time only tells reminders apart when both have one.
assert.equal(alreadyListed(listed,{ title:"Pay rent", date:"2026-12-01", repeat:"monthly", time:"09:00" }),true,"With a time vs without a time is still the same reminder");
const timed=[{ id:"t", title:"Meds", date:"2026-12-01", repeat:"daily", time:"08:00" }];
assert.equal(alreadyListed(timed,{ title:"Meds", date:"2026-12-01", repeat:"daily", time:"20:00" }),false,"Morning and evening doses are different reminders");
assert.equal(alreadyListed(timed,{ title:"Meds", date:"2026-12-01", repeat:"daily", time:"08:00" }),true);
// Editing: the edited reminder doesn't count against itself, but can't become a copy of another.
const two=[...listed,{ id:"b", title:"Call mum", date:"2026-12-05", repeat:"once", time:"" }];
assert.equal(alreadyListed(two,{ id:"a", title:"Pay rent", date:"2026-12-01", repeat:"monthly", time:"" },{ ignoreId:"a" }),false,"Saving an unchanged edit is allowed");
assert.equal(alreadyListed(two,{ id:"b", title:"Pay rent", date:"2027-03-01", repeat:"monthly", time:"" },{ ignoreId:"b" }),true,"Editing one reminder into a copy of another is refused");
// A brain dump with the same line twice adds it once.
assert.deepEqual(brainDumpLines("milk; milk\nMilk; eggs"),["milk","eggs"]);
assert.equal(alreadyListed([],{ title:"", date:"2026-12-01", repeat:"once" }),false);
assert.equal(alreadyListed(listed,{ title:"Pay rent", date:"bad", repeat:"monthly" }),false);
console.log("Gentle calendar duplicate guard passed");
import { readFileSync } from "node:fs";
const calendarScreen=readFileSync(new URL("../src/components/gentle-calendar.jsx",import.meta.url),"utf8");
assert.ok(calendarScreen.includes("alreadyListed(items,entry,{ignoreId:editingId})"),"Save runs the duplicate guard for edits too, leaving out the reminder being edited");
import {moveReminders} from "../src/gentle-calendar.mjs";
const calendarPair = ["Walk","Visit"].map((title,i)=>({id:"p"+i,title,repeat:"once",date:"2026-12-10"}));
const pairIds = calendarPair.map(entry=>entry.id);
const target = "2026-12-15";
const moved = moveReminders(calendarPair,{},pairIds,target);
assert.ok(moved.items.every(row=>row.date===target));
assert.equal(calendarPair[0].date,"2026-12-10");
for (const invalid of [
  moveReminders(calendarPair,{"p0:2026-12-10":true},pairIds,target),
  moveReminders(calendarPair,{"p1:2026-12-15":true},pairIds,target),
  moveReminders(calendarPair,{},pairIds,"2026-02-30"),
  moveReminders([...calendarPair,{...calendarPair[1],id:"p2",date:target}],{},pairIds,target),
  moveReminders([{...calendarPair[0],repeat:"daily"}],{},["p0"],target)
])assert.ok(invalid.error&&!invalid.items);
