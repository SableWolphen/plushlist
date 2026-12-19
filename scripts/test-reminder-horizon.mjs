// Reminders are scheduled three weeks ahead, so they keep coming when the app
// isn't opened, and never more than 400 at once (Android allows an app about
// 500 alarms); the soonest are kept. Runs the real scheduler with a fake plugin.
import assert from "node:assert/strict";
import vm from "node:vm";
import { build } from "esbuild";
import { personalScheduleAlertPlan, personalScheduleAlertsEnabled, setPersonalScheduleAlerts, personalScheduleAlertMode, setPersonalScheduleAlertMode } from "../src/personal-schedule-notifications.mjs";
import { clearAccountDeviceData } from "../src/account-device-storage.mjs";

const bundle = await build({ entryPoints: [new URL("../src/native-bridge.js", import.meta.url).pathname], bundle: true, write: false, format: "iife", platform: "browser", logLevel: "silent" });
const OWNER = "fixture-owner-one";
const FIXED = new Date(2026, 11, 12, 8, 0).getTime();
class FakeDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(FIXED); }
  static now() { return FIXED; }
}
function loadBridge() {
  const scheduled = [];
  const cancelled = [];
  const memory = new Map([["sb-pvitdhixycegmcovapyh-auth-token",JSON.stringify({access_token:"fixture",user:{id:OWNER}})]]);
  const localStorage = { getItem: (key) => (memory.has(key) ? memory.get(key) : null), setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key) };
  const noop = () => Promise.resolve();
  const window = {
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    Capacitor: { Plugins: { LocalNotifications: {
      createChannel: noop, registerActionTypes: noop, addListener() {},
      cancel: async ({notifications}) => cancelled.push(...notifications), getPending: async () => ({ notifications: scheduled }),
      schedule: async ({ notifications }) => { scheduled.push(...notifications); },
    } } },
    PlushLifeCare: {
      DAY_IDS: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
      localDateString: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      notificationId: (key) => [...String(key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7),
    },
  };
  const document = { addEventListener() {}, dispatchEvent() {}, querySelectorAll: () => [], getElementById: () => null };
  const context = vm.createContext({ window, document, localStorage, console: { error() {}, warn() {}, log() {} }, Date: FakeDate, Promise, setTimeout, clearTimeout, CustomEvent: class {}, KeyboardEvent: class {}, Event: class {} });
  vm.runInContext(bundle.outputFiles[0].text, context);
  return { native: window.PlushLifeNativeNotifications, scheduled, cancelled };
}
const base = { owner: OWNER, enabled: true, times: ["12:00"], quietStart: "22:00", quietEnd: "07:00", restDates: [] };

// A daily task reminder at 09:00 is scheduled for 21 days, the last one 20 days out.
let bridge = loadBridge();
await bridge.native.syncDailyReminders({ ...base, taskReminders: [{ taskKey: "walk", label: "Walk", time: "09:00", scheduleDays: [] }] });
const walks = bridge.scheduled.filter((item) => item.extra.plushlifeKind === "task-reminder");
assert.equal(walks.length, 21, "three weeks of daily task reminders");
const last = new Date(Math.max(...walks.map((item) => new Date(item.schedule.at).getTime())));
assert.equal(Math.round((last.getTime() - new Date(2026, 11, 12, 9, 0).getTime()) / 86400000), 20, "last one is 20 days after the first");
assert.equal(bridge.scheduled.filter((item) => item.extra.plushlifeKind === "daily-reminder").length, 21, "check-in reminders also run three weeks");

// Many tasks: capped at 400, soonest kept, in time order.
bridge = loadBridge();
const many = Array.from({ length: 30 }, (_, index) => ({ taskKey: "t" + index, label: "Task " + index, time: String(8 + (index % 12)).padStart(2, "0") + ":30", scheduleDays: [] }));
await bridge.native.syncDailyReminders({ ...base, times: ["08:00", "12:00", "17:00", "20:00"], taskReminders: many });
assert.equal(bridge.scheduled.length, 400, "never more than 400 at once");
const times = bridge.scheduled.map((item) => new Date(item.schedule.at).getTime());
assert.ok(times.every((time, index) => index === 0 || times[index - 1] <= time), "kept in time order");
const firstDayCount = bridge.scheduled.filter((item) => new Date(item.schedule.at).getDate() === 12).length;
assert.ok(firstDayCount > 20, "today's reminders are kept first");
console.log("Reminder horizon checks passed: three weeks ahead, capped at 400, soonest kept.");


// Use the same recurring and temporary schedule that Today displays. No
// notification preference is inferred from a previous account or a timed entry.
const kv=new Map(), store={getItem:k=>kv.get(k)||null,setItem:(k,v)=>kv.set(k,v),removeItem:k=>kv.delete(k)};
const other="fixture-owner-two";
assert.equal(personalScheduleAlertsEnabled(store,OWNER),false);
assert.equal(setPersonalScheduleAlerts(store,OWNER,true),true);
assert.equal(personalScheduleAlertsEnabled(store,OWNER),true);
assert.equal(personalScheduleAlertsEnabled(store,other),false);
clearAccountDeviceData(store,OWNER);
assert.equal(personalScheduleAlertsEnabled(store,OWNER),false);

const dateFor=(day)=>new Date(day+"T12:00:00");
const seq=(day,offset)=>{const d=dateFor(day);d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const projection={dayIdForDate:date=>["sun","mon","tue","wed","thu","fri","sat"][dateFor(date).getDay()],legacyScheduleToEntries:()=>[]};
const planned=personalScheduleAlertPlan("2026-12-12",[{day_id:"sat",entries:[{time:"10:00",text:"Take a walk"},{time:"10:00",text:"Take a walk"},{time:"",text:"Untimed"},{time:"22:15",text:"Quiet hour"}]}],
  [{id:"extra",start_date:"2026-12-14",end_date:"2026-12-14",entries:[{time:"18:00",text:"Dentist"}]}],projection,seq);
assert.equal(planned.filter(item=>item.title==="Take a walk").length,3,"one weekly alert per occurrence");
assert.equal(planned.some(item=>item.title==="Untimed"),false);
assert.equal(planned.filter(item=>item.title==="Dentist").length,1,"date-specific extra never repeats");
const calendarTime=new Date(2026,11,14,18);
bridge=loadBridge();
await bridge.native.syncDailyReminders({...base,discreet:false,
  taskReminders:[{taskKey:"appointment",label:"One-time task",time:"09:00",scheduleDays:["mon"],scheduleType:"once",onceDate:"2026-12-21"},
    {taskKey:"walk",label:"Take a walk",time:"10:00",scheduleDays:["sat"],pausedSince:"2026-12-12",pausedUntil:"2026-12-18"}],
  calendarReminders:[{key:"calendar-dentist",title:"Dentist",at:calendarTime.toISOString(),timed:true}],
  personalScheduleReminders:planned});
const schedulePings=bridge.scheduled.filter(n=>n.extra.plushlifeKind==="personal-schedule-reminder");
assert.equal(schedulePings.length,1,"restored task owns future exact slots; calendar owns matching one-off");
assert.equal(schedulePings[0].schedule.at.getDate(),12,"paused task must not suppress the separate weekly appointment");
assert.equal(schedulePings[0].title,"On your schedule: Take a walk");
const once=bridge.scheduled.filter(n=>n.extra.taskKey==="appointment");
assert.equal(once.length,1,"one-time reminder cannot leak onto prior or later Mondays");
assert.equal(once[0].schedule.at.getDate(),21);
await bridge.native.syncDailyReminders({enabled:false});
assert(bridge.cancelled.some(x=>x.id===schedulePings[0].id),"disabling clears pending schedule alerts");

bridge=loadBridge();
await bridge.native.syncDailyReminders({...base,discreet:true,personalScheduleReminders:planned});
const privatePings=bridge.scheduled.filter(n=>n.extra.plushlifeKind==="personal-schedule-reminder");
assert.equal(privatePings.length,4,"quiet hours suppress every 22:15 item");
assert(privatePings.every(n=>!JSON.stringify(n).match(/Dentist|Take a walk|Quiet hour/)),"no private schedule labels in the notification payload when discreet");
console.log("Schedule alerts passed: opt-in and account isolation, timed weekly and temporary entries, one-time and paused task bounds, quiet hours, discreet copy, deduplication and cancellation.");


const afternoonItems = [
  {key:"evening",date:"2026-12-13",minute:1170,title:"Evening stretch"},
  {key:"morning",date:"2026-12-13",minute:570,title:"Visit dentist"},
  {key:"middle",date:"2026-12-13",minute:700,title:"Walk the dogs"},
  {key:"later",date:"2026-12-13",minute:870,title:"Shop for treats"},
  {key:"duplicate",date:"2026-12-13",minute:570,title:"  VISIT   DENTIST "},
  {key:"passed",date:"2026-12-12",minute:580,title:"No catch-up this morning"},
  {key:"already-early",date:"2026-12-14",minute:420,title:"Too early for the summary"},
  {key:"untimed",date:"2026-12-15",minute:null,title:"Not scheduled"},
  {key:"invalid",date:"2026-02-30",minute:570,title:"Invalid date"},
];
assert.equal(setPersonalScheduleAlerts(store,OWNER,true),true);
assert.equal(personalScheduleAlertMode(store,OWNER),"each","prior on setting keeps individual alerts");
assert.equal(setPersonalScheduleAlertMode(store,OWNER,"morning"),true);
assert.equal(personalScheduleAlertMode(store,OWNER),"morning");
assert.equal(personalScheduleAlertMode(store,other),"off");
assert.equal(setPersonalScheduleAlertMode(store,OWNER,"unexpected"),false);
assert.equal(personalScheduleAlertMode(store,OWNER),"morning");
clearAccountDeviceData(store,OWNER);
assert.equal(personalScheduleAlertMode(store,OWNER),"off");
const digestBase = {...base, personalScheduleReminderMode:"morning", personalScheduleReminders:afternoonItems};
const personal = item=>item.extra.plushlifeKind.startsWith("personal-schedule");
bridge=loadBridge();
await bridge.native.syncDailyReminders({...digestBase,discreet:false});
const summary=bridge.scheduled.filter(personal);
assert.equal(summary.length,1,"only dates with upcoming times receive one alert, no individual alerts or catch-up");
assert.equal(summary[0].extra.plushlifeKind,"personal-schedule-summary");
assert.equal(summary[0].extra.scheduleDate,"2026-12-13");
assert.equal(summary[0].extra.owner,OWNER);
assert.equal(summary[0].actionTypeId,undefined,"summary has no snooze action");
assert.equal(summary[0].schedule.at.getHours(),8);
assert.equal(summary[0].schedule.at.getMinutes(),0);
assert.equal(summary[0].body,"9:30 AM Visit dentist · 11:40 AM Walk the dogs · 2:30 PM Shop for treats · +1 more");
await bridge.native.syncDailyReminders({...digestBase,personalScheduleReminderMode:"off"});
assert(bridge.cancelled.some(item=>item.id===summary[0].id),"switching off clears a queued summary");
assert.equal(bridge.scheduled.filter(personal).length,1,"off doesn't trust stale entries");

bridge=loadBridge();
await bridge.native.syncDailyReminders({...digestBase,discreet:true,quietEnd:"10:15"});
const quietSummary=bridge.scheduled.filter(personal);
assert.equal(quietSummary.length,1);
assert.equal(quietSummary[0].schedule.at.getHours(),10);
assert.equal(quietSummary[0].schedule.at.getMinutes(),15);
assert(!JSON.stringify(quietSummary).match(/dentist|dogs|treats|stretch/i),"discreet summary never contains event names");
bridge=loadBridge();
await bridge.native.syncDailyReminders({...digestBase,quietEnd:"12:00"});
assert.equal(bridge.scheduled.filter(personal).length,0,"don't send an afternoon morning summary");
console.log("Morning schedule summary passed: opt-in compatibility, one per date, no late catch-up, discreet payload, quiet hours, and disabling.");
