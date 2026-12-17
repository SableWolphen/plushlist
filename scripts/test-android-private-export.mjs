import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {androidExportBridge, fitsAndroidExport, saveAndroidExport} from "../src/android-private-export.mjs";
import {normalizeStudio} from "../src/habit-studio-model.js";
import {HABIT_LOG_DATE_LIMIT} from "../src/habit-log-retention.mjs";

const pending = () => {let resolve; const promise=new Promise(r=>resolve=r); return {promise,resolve}};
function simulator({outcome="saved", wait, knownOwner=true, initialActive=true, failVerify=0}={}) {
  const calls=[], handlers=new Set();
  let allowed=initialActive;
  let verified=0;
  const ctrl=new AbortController();
  const fixture={
    requestId:()=> "4ad0108e-1234-4111-a34b-09b1feefeaf2",
    picker:{
      async chooseDocument(metadata){calls.push(["picker",metadata]);return wait?await wait.promise:{status:"selected"};},
      async cancel(metadata){calls.push(["cancel",metadata]);},
    },
    channel:{
      addEventListener(_type,listener){handlers.add(listener);},
      removeEventListener(_type,listener){handlers.delete(listener);},
      postMessage(wire){
        calls.push(["write",JSON.parse(wire)]);
        for(const l of [...handlers]){
          l({data:JSON.stringify({requestId:"foreign",status:"saved"})});
          l({data:JSON.stringify({requestId:fixture.requestId(),status:outcome})});
        }
      },
    },
  };
  return {calls,handlers,ctrl,fixture,close:()=>{allowed=false;ctrl.abort();},run:()=>saveAndroidExport({bridge:fixture,
    metadata:{filename:"plushlife-private-copy-2026-12-17.json",mime:"application/json"},
    verify:async()=>{calls.push(["verify",++verified]);if(!knownOwner||verified===failVerify)throw Error("wrong account");},
    readContent:()=>{calls.push(["content"]);return '{"ownHabit":42,"unit":"pages"}';},
    active:()=>allowed,signal:ctrl.signal,onPicker:()=>calls.push(["shown"]),
  })};
}

const normal=simulator();
assert.equal(await normal.run(),"saved");
assert.deepEqual(normal.calls.map(([op])=>op),["verify","shown","picker","verify","content","write"]);
assert.deepEqual(Object.keys(normal.calls.find(x=>x[0]==="picker")[1]).sort(),["filename","mime","requestId"]);
assert.deepEqual(Object.keys(normal.calls.find(x=>x[0]==="write")[1]).sort(),["content","requestId"]);
assert.equal(normal.handlers.size,0);

const denied=simulator({knownOwner:false});
await assert.rejects(denied.run());
assert.deepEqual(denied.calls.map(([op])=>op),["verify"]);

const lost=simulator({failVerify:2});
assert.equal(await lost.run(),"incomplete");
assert.deepEqual(lost.calls.map(([op])=>op),["verify","shown","picker","verify","cancel"]);

const choice=pending();
const changed=simulator({wait:choice});
const switched=changed.run();
await Promise.resolve(); // existing verified user opened the picker
changed.close();
choice.resolve({status:"selected"});
assert.equal(await switched,"incomplete");
assert.deepEqual(changed.calls.map(([op])=>op),["verify","shown","picker","cancel"],"late picker result cannot read or send old account's bytes");

const cancelChoice=pending();
const cancelled=simulator({wait:cancelChoice});
const cancelledSave=cancelled.run();
cancelChoice.resolve({status:"cancelled"});
assert.equal(await cancelledSave,"cancelled");
assert.ok(!cancelled.calls.some(([op])=>op==="content"||op==="write"));

const fail=simulator({outcome:"incomplete"});
assert.equal(await fail.run(),"incomplete");
assert.equal(fail.calls.filter(([op])=>op==="write").length,1,"provider failure never retries on the same file");

const d=index=>new Date(Date.UTC(2026,0,index+1)).toISOString().slice(0,10);
const normalized=normalizeStudio({logs:Object.fromEntries(
  Array.from({length:HABIT_LOG_DATE_LIMIT+5},(_,i)=>[d(i),{walk:{amount:i,unit:"minutes"}}])
)});
assert.equal(HABIT_LOG_DATE_LIMIT,180);
assert.equal(Object.keys(normalized.logs).length,180);
assert.equal(normalized.logs[d(4)],undefined,"current storage has no hidden backfill");
assert.equal(normalized.logs[d(5)].walk.amount,5);
assert.equal(normalized.logs[d(184)].walk.amount,184);
assert.equal(fitsAndroidExport("a".repeat(196_608)),true);
assert.equal(fitsAndroidExport("🧸".repeat(49_153)),false,"size guard uses UTF-8 bytes");

assert.equal(androidExportBridge({Capacitor:{isNativePlatform:()=>true,getPlatform:()=>"android",isPluginAvailable:()=>false}}),null);
assert.equal(androidExportBridge({Capacitor:{isNativePlatform:()=>true,getPlatform:()=>"ios",isPluginAvailable:()=>true}}),null);
const plugin=fs.readFileSync("android/app/src/main/java/com/PlushLife/PrivateExportSavePlugin.java","utf8");
assert.match(plugin,/Intent\.ACTION_CREATE_DOCUMENT/);
assert.match(plugin,/Collections\.singleton\(ORIGIN\)/);
assert.match(plugin,/!isMainFrame/);
assert.match(plugin,/data\.getFlags\(\) & Intent\.FLAG_GRANT_WRITE_URI_PERMISSION/);
assert.match(plugin,/checkUriPermission\(uri, Process\.myPid\(\), Process\.myUid\(\),/);
assert.match(plugin,/private static final String ORIGIN = "https:\/\/localhost"/);
assert.ok(!/takePersistableUriPermission|Log\.[a-z]+\(|@PluginMethod\s+public void (write|save|send)/.test(plugin),"no persistent URI access, payload logs, or Capacitor payload methods");
const manifest=fs.readFileSync("android/app/src/main/AndroidManifest.xml","utf8");
assert.ok(!/MANAGE_EXTERNAL_STORAGE|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE/.test(manifest));
const java=spawnSync("java",["-m","jdk.compiler/com.sun.tools.javac.Main","-version"],{encoding:"utf8"});
if(java.status===0){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"plush-private-ticket-java-"));
  try {
    const compile=spawnSync("java",["-m","jdk.compiler/com.sun.tools.javac.Main","-d",tmp,
      "android/app/src/main/java/com/PlushLife/PrivateExportTicket.java","scripts/fixtures/PrivateExportTicketChecks.java"],{encoding:"utf8"});
    assert.equal(compile.status,0,compile.stderr);
    const run=spawnSync("java",["-cp",tmp,"com.PlushLife.PrivateExportTicketChecks"],{encoding:"utf8"});
    assert.equal(run.status,0,run.stderr);
    console.log(run.stdout.trim());
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
} else console.log("Android ticket native JVM proof skipped because no Java compiler module is available.");
console.log("Android export bridge tests passed: two account checks, metadata-only chooser, local retention boundary, cancelled or failed save, and no stale payload.");
