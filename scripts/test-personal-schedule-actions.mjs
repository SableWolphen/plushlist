import assert from "node:assert/strict";
import vm from "node:vm";
import { build } from "esbuild";

const bundle = await build({entryPoints:[new URL("../src/native-bridge.js",import.meta.url).pathname],bundle:true,write:false,format:"iife",platform:"browser",logLevel:"silent"});
const OWNER = "fixture-owner-one", OTHER = "fixture-owner-two";
const SESSION = "sb-pvitdhixycegmcovapyh-auth-token";
const CLOCK = new Date(2026,11,14,9,0).getTime();
const before = CLOCK - 5*60*1000;
const DAY = "2026-12-14";
const kind = "personal-schedule-reminder";
const actionId = "plushlife-schedule-snooze-10";
const seed = {owner:OWNER,enabled:true,times:["12:00"],quietStart:"22:00",quietEnd:"07:00",discreet:true,personalScheduleReady:true,
  personalScheduleReminders:[{key:DAY+"-weekly-0",date:DAY,minute:540,title:"A real event with private subject"}]};
const flush = () => new Promise(resolve=>setImmediate(resolve));

function start(memory = new Map()) {
  let now=before;
  const DateFixture = class extends Date {
    constructor(...args) { if (args.length) super(...args); else super(now); }
    static now(){return now;}
  };
  const posted=[], notices=[], listeners={}, pending=new Map(), actionTypes=[], cancelled=[];
  const localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k)};
  const switchUser=owner=>localStorage.setItem(SESSION,JSON.stringify({access_token:"token",user:{id:owner}}));
  switchUser(OWNER);
  const LocalNotifications={
    createChannel:async()=>{},registerActionTypes:async({types})=>{actionTypes.push(...types);},
    addListener:(name,handler)=>{listeners[name]=handler;}, getPending:async()=>({notifications:[...pending.values()]}),
    schedule:async({notifications})=>{posted.push(...notifications);notifications.forEach(n=>pending.set(n.id,n));},
    cancel:async({notifications})=>{cancelled.push(...notifications);notifications.forEach(({id})=>pending.delete(id));},
  };
  const localDateString=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  const window={addEventListener(){},removeEventListener(){},Capacitor:{Plugins:{LocalNotifications}},PlushLifeCare:{localDateString,DAY_IDS:["sun","mon","tue","wed","thu","fri","sat"],notificationId:s=>[...String(s)].reduce((h,c)=>(h*31+c.charCodeAt(0))|0,7)},dispatchEvent:event=>notices.push(event.type)};
  const document={addEventListener(){},dispatchEvent(){},getElementById(){return null;},querySelectorAll(){return [];}};
  vm.runInContext(bundle.outputFiles[0].text,vm.createContext({window,document,Date:DateFixture,localStorage,console,Promise,setTimeout,clearTimeout,Event:class{constructor(type){this.type=type;}},CustomEvent:class{constructor(type){this.type=type;}}}));
  return {api:window.PlushLifeNativeNotifications,memory,posted,notices,actionTypes,cancelled,switchUser,
    clock:(t=CLOCK)=>{now=t;}, fire:(actionId,notification)=>listeners.localNotificationActionPerformed({actionId,notification})};
}

const fixture=start();
await fixture.api.syncDailyReminders(seed);
const original=fixture.posted.find(n=>n.extra.plushlifeKind===kind);
assert(original,"a real personal schedule notification is generated");
assert.equal(original.actionTypeId,"plushlife-schedule-actions-v1");
assert.equal(fixture.actionTypes[0].actions[0].id,actionId);
assert(!JSON.stringify(original).includes("private subject"));
fixture.clock();
fixture.fire("tap",original);
assert.equal(fixture.api.takeScheduleDate(OWNER),DAY);
assert.equal(fixture.api.takeScheduleDate(OWNER),"","open a schedule only once per event");
assert(fixture.notices.includes("plushlife:open-schedule-reminder"));
const afterTap=fixture.notices.length;
fixture.fire(actionId,original);
fixture.fire(actionId,original);
await flush();
const snoozed=fixture.posted.filter(n=>n.extra.plushlifeKind==="personal-schedule-snooze");
assert.equal(snoozed.length,1,"repeat native callbacks do not create another snooze");
assert.equal(snoozed[0].schedule.at.getTime(),CLOCK+600000);
assert.equal(snoozed[0].actionTypeId,undefined,"snoozed follow-up has no second snooze action");
assert.equal(snoozed[0].extra.scheduleDate,DAY);
assert.equal(fixture.notices.length,afterTap,"snooze never dispatches calendar navigation");
assert(!JSON.stringify(snoozed[0]).includes("private subject"));

const cold=start();
cold.clock();
cold.fire("tap",original);
await cold.api.syncDailyReminders(seed);
assert.equal(cold.api.takeScheduleDate(OWNER),DAY,"pending cold-start tap survives authenticated hydration");
const coldSnooze=start();
coldSnooze.clock();
coldSnooze.fire(actionId,original);
await coldSnooze.api.syncDailyReminders({...seed,personalScheduleReady:false,personalScheduleReminders:[]});
assert.equal(coldSnooze.posted.filter(n=>n.extra.plushlifeKind==="personal-schedule-snooze").length,0);
await coldSnooze.api.syncDailyReminders(seed);
assert.equal(coldSnooze.posted.filter(n=>n.extra.plushlifeKind==="personal-schedule-snooze").length,1,"cold-start snooze waits for the actual plan");
const restarted=start(fixture.memory);
restarted.clock();
await restarted.api.syncDailyReminders(seed);
restarted.fire(actionId,original);
await flush();
assert.equal(restarted.posted.filter(n=>n.extra.plushlifeKind==="personal-schedule-snooze").length,0,"even after restart there is no second snooze");

for(const options of [{...seed,personalScheduleReminderMode:"morning"},{...seed,enabled:false},{...seed,personalScheduleReminders:[]},
  {...seed,personalScheduleReminders:[{...seed.personalScheduleReminders[0],title:"Changed title"}]},
  {...seed,quietStart:"09:05",quietEnd:"11:00"}]) {
  const stale=start();
  stale.clock();
  await stale.api.syncDailyReminders(options);
  stale.fire(actionId,original);
  await flush();
  assert.equal(stale.posted.filter(n=>n.extra.plushlifeKind==="personal-schedule-snooze").length,0,"changed or deleted, disabled, or quiet-hour move stays quiet");
}
await fixture.api.syncDailyReminders({...seed,personalScheduleReminders:[]});
assert(fixture.cancelled.some(n=>n.id===snoozed[0].id),"removed schedule cancels an already pending snooze");

const cross=start();
cross.clock();
cross.fire("tap",original);
cross.switchUser(OTHER);
await cross.api.syncDailyReminders({...seed,owner:OTHER});
assert.equal(cross.api.takeScheduleDate(OTHER),"","never open an old account's schedule");
cross.fire(actionId,original);
await flush();
assert.equal(cross.posted.filter(n=>n.extra.plushlifeKind==="personal-schedule-snooze").length,0,"never snooze a different account's alert");

const digest=start();
digest.clock();
await digest.api.syncDailyReminders({...seed,personalScheduleReminderMode:"morning"});
const summary={id:7,extra:{plushlifeKind:"personal-schedule-summary",scheduleDate:DAY,owner:OWNER}};
digest.fire("tap",summary);
assert.equal(digest.api.takeScheduleDate(OWNER),DAY,"summary uses the same authenticated dated routing");
digest.fire(actionId,summary);
await flush();
assert.equal(digest.posted.filter(n=>n.extra.plushlifeKind==="personal-schedule-snooze").length,0,"the digest doesn't expose a snooze action");
console.log("Personal schedule actions: safe cold/warm calendar routing, one 10-minute snooze, real plugin callback shape, stale, privacy, account and quiet-hour guards.");
