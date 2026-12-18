// JS bridge protocol tests with durable storage/native queue stand-ins. Real
// Android PendingIntent and SharedPreferences checks run in the emulator probe.
import assert from "node:assert/strict";
import fs from "node:fs";
import { drainWidgetActions } from "../src/widget-actions.mjs";

const read = file => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const java = file => read(`android/app/src/main/java/com/PlushLife/${file}.java`);
const receiver = read("android/app/src/main/AndroidManifest.xml").match(/<receiver[\s\S]*?android:name="\.PlushLifeWidgetProvider"[\s\S]*?>/)?.[0] || "";
assert.match(receiver, /android:exported="false"/);
assert.match(java("MainActivity"), /protected void onNewIntent\(Intent intent\) \{\s*stripTaskActionExtras\(intent\);/);
assert.match(java("PlushLifeWidgetProvider"), /setData\(Uri\.parse\("plushlife:\/\/shortcut\/today"\)\)/);
assert.match(java("PlushLifeWidgetProvider"), /PendingIntent.getActivity\([\s\S]*?PendingIntent.FLAG_UPDATE_CURRENT \| PendingIntent.FLAG_IMMUTABLE/);
assert.doesNotMatch(java("PlushLifeWidgetProvider"), /getBroadcast|WidgetActionQueue\.enqueue/);
assert.doesNotMatch(java("WidgetBridgePlugin"), /consumeWidgetAction|click\(|getIntent\(\)\.getStringExtra/);
assert.match(read("src/app-source.jsx"), /window\.__plushlifeWidgetDataOwnedByApp = true;/, "old Android cannot DOM-click task controls");

const day="2026-12-17", owner="fixture-owner-one";
const action = {id:"776c5c88-2627-4c0d-8e3f-d6fdc438d857-0",owner,day,taskKey:"brush",previous:false,completed:true};
function harness(items=[action]) {
  const queue=[...items], log=[], edits=[], notices=[], map=new Map();
  let ackFails=false, ready=true, active=owner, today=day, done=false, available=true, durable=true, storageFails=false;
  const bridge = {
    peekWidgetAction: async()=>({action:queue[0]}),
    acknowledgeWidgetAction: async (result)=>{
      log.push(result);
      if(ackFails || result.id!==queue[0]?.id)return {removed:false};
      queue.shift();return {removed:true};
    },
  };
  const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>{if(storageFails)throw Error();map.set(k,v);},removeItem:k=>map.delete(k)};
  const drain=()=>drainWidgetActions(bridge,()=>({
    owner:active,ready,today:()=>today,hasTask:({taskKey})=>available&&taskKey==="brush",isDone:()=>done,
    commit:async(...args)=>{edits.push(args);done=args[2];return durable;},notice:m=>notices.push(m),
  }),store);
  return {queue,log,edits,notices,map,drain,
    ackFails:v=>ackFails=v, ready:v=>ready=v, owner:v=>active=v, today:v=>today=v, done:v=>done=v, available:v=>available=v, durable:v=>durable=v, storageFails:v=>storageFails=v };
}

{
  const h=harness();h.ready(false);await h.drain();
  assert.equal(h.queue.length,1,"hydration is not a rejection or an ack");
  assert.deepEqual(h.edits,[]);
  h.owner(null);h.ready(true);await h.drain();
  assert.equal(h.queue.length,1,"signed-out cannot peek-and-pop or write");
  h.owner(owner);await h.drain();
  assert.deepEqual(h.edits,[["brush",day,true]]);
  assert.deepEqual(h.log,[{id:action.id,saved:true}]);
}
for(const scenario of [
  h=>h.owner("somebody-else"),
  h=>h.today("2026-12-18"),
  h=>h.available(false),
  h=>h.storageFails(true),
]) {
  const h=harness();scenario(h);await h.drain();
  assert.deepEqual(h.edits,[]);
  assert.equal(h.log[0].saved,false);
  assert.match(h.notices[0],/Check Today/);
}
{
  const h=harness([{id:"legacy"}]);await h.drain();assert.equal(h.log[0].saved,false);
  const undo=harness([{...action,previous:true,completed:false}]);undo.done(true);await undo.drain();
  assert.deepEqual(undo.edits,[["brush",day,false]]);
}
{
  const h=harness();h.ackFails(true);await h.drain();
  assert.equal(h.queue.length,1,"an unacknowledged check remains native");
  assert.deepEqual(h.edits,[["brush",day,true]]);
  // Simulated process restart and a newer explicit Undo.
  h.ackFails(false);h.done(false);await h.drain();
  assert.equal(h.edits.length,1,"persistent receipt prevents reapplying saved check");
  assert.equal(h.queue.length,0);
}
{
  const h=harness();h.map.set(`plushlife:widget-receipt:v1:${action.id}`,"started");
  await h.drain();
  assert.deepEqual(h.edits,[],"an interrupted uncertain source action must not be replayed");
  assert.equal(h.log[0].saved,false);
}
{
  const h=harness();h.durable(false);await h.drain();
  assert.equal(h.log[0].saved,false,"a local-write error never claims saved");
}
console.log("Widget checks: exact occurrence, no wrong owner/date, hold for hydration, explicit Undo, durable receipt and restart.");
