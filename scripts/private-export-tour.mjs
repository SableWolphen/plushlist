import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {chromium} from "playwright";
import {serveWww, answerSupabase, fixtures, returningSession, keepRealtimeLocal, session, SUPABASE_HOST, STORAGE_KEY, USER_ID} from "./screen-tour.mjs";

const OTHER="00000000-0000-4000-8000-000000000099";
const studioKey="plushlife:habit-studio:"+USER_ID+":v1";
const legacyKey="plushlist-pending-"+USER_ID;
const heldLegacy=JSON.stringify([{progressDate:"2025-01-15",completedKeys:["synthetic-unsynced-held-key"],taskKey:"synthetic-unsynced-held-key",completed:true}]);
const day=index=>new Date(Date.UTC(2025,0,index+1)).toISOString().slice(0,10);
const out=path.resolve(process.argv[3] || "private-export-tour");
fs.mkdirSync(out,{recursive:true});
const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const json=(route,value,status=200,headers={})=>route.fulfill({status,contentType:"application/json",
  headers:{"access-control-allow-origin":"*","access-control-expose-headers":"content-range",...headers},body:JSON.stringify(value)});

async function waitForAndroidFixture(page, event) {
  const till=Date.now()+12000;
  while (Date.now()<till) {
    if (await page.evaluate(name=>{
      const fixture=window.__privateExportAndroidFixture;
      return name==="cancel" ? fixture?.cancelled.length===1 : typeof fixture?.finish==="function";
    },event)) return;
    await new Promise(resolve=>setTimeout(resolve,60));
  }
  assert.fail("Expected simulated Android boundary: "+event);
}

async function scenario(kind, run) {
  const mobile=kind!=="desktop";
  const context=await browser.newContext({viewport:{width:mobile?320:1350,height:840},isMobile:mobile,hasTouch:mobile,
    serviceWorkers:"block",reducedMotion:"reduce",acceptDownloads:true,timezoneId:"UTC"});
  await returningSession(context);
  await keepRealtimeLocal(context);
  await context.addInitScript(([key,other,native,queueKey,legacy,hasSaveAs])=>{
    if (native) window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",isPluginAvailable:()=>false,Plugins:{}};
    if (hasSaveAs) {
      const mock={choices:[],cancelled:[],payloads:[],response:"saved",finish:null};
      window.__privateExportAndroidFixture=mock;
      const port=new EventTarget();
      port.postMessage=wire=>{
        const value=JSON.parse(wire);
        mock.payloads.push(value);
        queueMicrotask(()=>port.dispatchEvent(new MessageEvent("message",{data:JSON.stringify({requestId:value.requestId,status:mock.response})})));
      };
      window.PlushPrivateExportWriter=port;
      window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",
        isPluginAvailable:name=>name==="PrivateExportSave",Plugins:{PrivateExportSave:{
          chooseDocument(options){mock.choices.push(options);return new Promise(resolve=>{mock.finish=status=>{mock.finish=null;resolve({status});};});},
          async cancel(options){mock.cancelled.push(options);}
        }}
      };
    }
    localStorage.setItem(key,JSON.stringify({version:1,goals:{walk:{minimum:3,stretch:5,unit:"miles",weeklyTarget:3,weeklyMode:"calendar",weeklySince:"2025-01-01"}},
      logs:{"2025-01-01":{walk:{amount:2.5,unit:"miles",minimum:false,stretch:false}},
        "2025-01-02":{walk:{amount:null,unit:"miles",lighter:true,minimum:false,stretch:false}}},
      routine:["synthetic-routine-only-key"],reviews:{"2025-01-01":"not-for-export"}}));
    if (legacy) localStorage.setItem(queueKey,legacy);
    localStorage.setItem(other,JSON.stringify({version:1,goals:{private:{minimum:999,stretch:1000,unit:"other-account-local-secret"}},logs:{}}));
  },[studioKey,"plushlife:habit-studio:"+OTHER+":v1",kind==="native",legacyKey,kind==="desktop"?heldLegacy:null,kind.startsWith("android")]);
  const fixture=fixtures({timezone:"UTC",dark_mode:mobile,appearance_theme:mobile?"ocean":null});
  const own={...fixture,daily_progress:Array.from({length:431},(_,index)=>({user_id:USER_ID,progress_date:day(index),
    completed_keys:["tour-walk","tour-walk"],updated_at:day(index)+"T12:00:00Z"})),
    rest_days:[{user_id:USER_ID,rest_date:day(2),created_at:day(2)+"T12:00:00Z"}],
    private_notes:[{user_id:USER_ID,note_date:day(8),body:"Synthetic own reflection",prompt:"Synthetic prompt",updated_at:day(8)+"T12:00:00Z",
      refresh_token:"synthetic-table-token"}],
    support_notes:[{owner_user_id:USER_ID,caregiver_user_id:OTHER,body:"other-person-note"}],
  };
  if (kind==="android-limit") own.private_notes=Array.from({length:180},(_,index)=>({user_id:USER_ID,
    note_date:day(index),body:"Synthetic retained note. ".repeat(56),prompt:"",updated_at:day(index)+"T12:00:00Z"}));
  const state={mode:"ok",exportQueries:[],authRequests:0,downloads:[],wait:null};
  await context.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if (url.href.startsWith(base)) return route.continue();
    if (url.hostname!==SUPABASE_HOST) return route.abort();
    if (route.request().method()==="OPTIONS") return answerSupabase(route,fixture);
    if (url.pathname.startsWith("/auth/v1/user")) {
      state.authRequests++;
      if (state.mode==="foreign-auth") return json(route,{...session().user,id:OTHER});
    }
    if (url.pathname.startsWith("/rest/v1/") && /count=exact/.test(route.request().headers().prefer||"")
      && url.searchParams.has("limit")) {
      const table=url.pathname.split("/")[3];
      const columns=url.searchParams.get("select").split(",");
      const offset=Number(url.searchParams.get("offset")||0);
      const limit=Number(url.searchParams.get("limit"));
      state.exportQueries.push({table,columns,offset,limit,owner:url.searchParams.get("user_id")});
      const rows=(own[table]||[]);
      if (state.mode==="pending" && table==="daily_progress") {
        state.wait?.start();
        await state.wait?.release;
      }
      if (state.mode==="fail-page" && table==="daily_progress" && offset===200) return json(route,{message:"synthetic failure"},500);
      const data=rows.slice(offset,offset+limit).map(raw=>Object.fromEntries(columns.map(name=>[name,raw[name]??null])));
      if (state.mode==="foreign-row" && table==="daily_progress" && data.length) data[0].user_id=OTHER;
      return json(route,data,206,{"content-range":data.length?offset+"-"+(offset+data.length-1)+"/"+rows.length:"*/0"});
    }
    return answerSupabase(route,fixture);
  });
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("download",item=>state.downloads.push(item));
  try {
    await page.goto(base+"?view=today");
    await page.getByRole("button",{name:"Open settings",exact:true}).first().click();
    await page.getByRole("button",{name:/Privacy & Data/}).click();
    const panel=page.getByRole("region",{name:"Download my data",exact:true});
    await panel.waitFor();
    assert.ok(await page.getByRole("button",{name:"Restore from backup"}).isVisible(),"Existing restore remains in Settings");
    assert.ok(await page.getByText("On-device backup",{exact:true}).first().isVisible(),"Encrypted backup remains a separate Settings section");
    await run({page,context,panel,state});
    assert.ok(await page.evaluate(()=>document.scrollingElement.scrollWidth<=document.documentElement.clientWidth+1),"no sideways scroll");
    assert.deepEqual(errors,[]);
    await page.screenshot({path:path.join(out,kind+".png")});
    console.log("Private export Settings entry passed:",kind);
  }finally{await context.close();}
}

try {
  await scenario("desktop",async({page,panel,state})=>{
    await panel.getByLabel(/Include habit goals/).check();
    await panel.getByText(/Restore can import supported account records from JSON, but not habit goals and amounts/).waitFor();
    await panel.getByText(/Neither download is encrypted/).waitFor();
    await panel.getByRole("button",{name:"Prepare private JSON"}).click();
    const save=panel.getByRole("button",{name:"Save JSON file"});
    await save.waitFor();
    assert.equal(state.downloads.length,0,"preparation is never automatic delivery");
    const [download]=await Promise.all([page.waitForEvent("download"),save.click()]);
    assert.match(download.suggestedFilename(),/^plushlife-private-copy-\d{4}-\d{2}-\d{2}\.json$/);
    const bytes=fs.readFileSync(await download.path(),"utf8");
    const payload=JSON.parse(bytes);
    assert.equal(payload.daily_progress.length,431);
    assert.equal(payload.export_manifest.records.daily_progress,431);
    assert.deepEqual(state.exportQueries.filter(r=>r.table==="daily_progress").map(r=>r.offset),[0,200,400]);
    assert.ok(state.exportQueries.every(r=>r.owner==="eq."+USER_ID && !r.columns.includes("*")));
    assert.equal(payload.on_device_habit_amounts.amount_logs["2025-01-01"].walk.amount,2.5);
    assert.equal(payload.on_device_habit_amounts.amount_logs["2025-01-02"].walk.amount,null);
    assert.equal(payload.on_device_habit_amounts.amount_logs["2025-01-02"].walk.lighter,true);
    assert.equal(payload.on_device_habit_amounts.goals.walk.weeklyMode,"calendar");
    assert.equal(payload.on_device_habit_amounts.goals.walk.weeklySince,"2025-01-01");
    assert.ok(bytes.includes("Synthetic own reflection"));
    for (const item of ["other-person-note","other-account-local-secret","synthetic-table-token","not-for-export","synthetic-routine-only-key","synthetic-unsynced-held-key",OTHER]) assert.ok(!bytes.includes(item));
    assert.ok(!state.exportQueries.some(r=>/guardian|caregiver|support_|auth|payment/.test(r.table)));

    await panel.getByRole("button",{name:"Prepare daily progress CSV"}).click();
    const [csv]=await Promise.all([page.waitForEvent("download"),panel.getByRole("button",{name:"Save CSV file"}).click()]);
    assert.match(csv.suggestedFilename(),/^plushlife-daily-progress-.*\.csv$/);
    const rows=fs.readFileSync(await csv.path(),"utf8");
    assert.ok(rows.startsWith("date,completed_steps,rest_day\r\n2025-01-01,1,no\r\n"));
    assert.ok(rows.includes("2025-01-03,1,yes"));
    assert.ok(!/reflection|miles|token/.test(rows));
    assert.equal(rows.trim().split("\r\n").length,432);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),legacyKey),heldLegacy,"portable exports must not read, merge, or erase held changes");
    await page.getByRole("button",{name:/Back/}).click();
    await page.getByRole("button",{name:/^Account/}).click();
    await page.getByText("Waiting changes on this device",{exact:true}).click();
    const [waiting]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download waiting changes"}).click()]);
    assert.equal(waiting.suggestedFilename(),"plushlife-waiting-changes.json");
    const held=JSON.parse(fs.readFileSync(await waiting.path(),"utf8"));
    assert.equal(held.format,"plushlife-waiting-completions-v1");
    assert.equal(held.legacySnapshotText,heldLegacy);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),legacyKey),heldLegacy);
    assert.equal(await page.getByRole("region",{name:"Download my data",exact:true}).count(),0,"Account recovery is still separate from private exports");
  });
  await scenario("mobile",async({panel,state,context,page})=>{
    const prepare=panel.getByRole("button",{name:"Prepare private JSON"});
    const save=panel.getByRole("button",{name:"Save JSON file"});
    await context.setOffline(true);
    await prepare.click();
    await panel.getByText(/You’re offline/).waitFor();
    await context.setOffline(false);
    state.mode="fail-page";
    await prepare.click();
    await panel.getByText(/Some of the selected records couldn’t be verified/).waitFor();
    assert.equal(await save.count(),0);
    state.mode="foreign-row";
    await prepare.click();
    await panel.getByText(/We couldn’t verify this account/).waitFor();
    assert.equal(await save.count(),0);
    state.mode="ok";
    await prepare.click();
    await save.waitFor();
    state.mode="foreign-auth";
    await save.click();
    await panel.getByText(/We couldn’t verify this account/).waitFor();
    assert.equal(await save.count(),0);
    assert.equal(state.downloads.length,0,"an identity change at delivery must not save any file");
    state.mode="ok";
    await prepare.click();
    await save.waitFor();
    const [download]=await Promise.all([page.waitForEvent("download"),save.click()]);
    const payload=JSON.parse(fs.readFileSync(await download.path(),"utf8"));
    assert.equal(payload.export_manifest.on_device_habits,"not_requested");
    assert.ok(!Object.hasOwn(payload,"on_device_habit_amounts"),"private local habits must be explicitly selected");
  });
  await scenario("switched",async({panel,state,page})=>{
    const prepare=panel.getByRole("button",{name:"Prepare private JSON"});
    let release;
    let start;
    const waiting=new Promise(resolve=>{start=resolve});
    state.wait={start,release:new Promise(resolve=>{release=resolve})};
    state.mode="pending";
    await prepare.click();
    await waiting;
    await page.evaluate(([key,user])=>{
      const channel=new BroadcastChannel(key);channel.postMessage({event:"SIGNED_IN",session:{user:{id:user,email:"second@example.invalid"}}});channel.close();
    },[STORAGE_KEY,OTHER]);
    try {
      await page.waitForFunction(() => !document.querySelector('[aria-labelledby="pl-private-export-title"]')?.textContent.includes("Checking your synced records"));
      const before=state.exportQueries.length;
      release();
      await page.waitForFunction(() => {
        const panel=document.querySelector('[aria-labelledby="pl-private-export-title"]');
        return !panel || !panel.textContent.includes("Checking your synced records");
      });
      await new Promise(resolve=>setTimeout(resolve,220));
      assert.equal(state.exportQueries.length,before,"a late reply cannot start the next table under a switched user");
    } finally {release();}
    assert.equal(await panel.getByRole("button",{name:"Save JSON file"}).count(),0);
    assert.equal(state.downloads.length,0,"a pending request must not issue a file after account switch");
  });
  await scenario("android",async({panel,state,page})=>{
    const prepare=panel.getByRole("button",{name:"Prepare private JSON"});
    const save=panel.getByRole("button",{name:"Save as JSON file"});
    await panel.getByLabel(/Include habit goals and amounts from this app/).check();
    await panel.getByText(/180 most recent logged dates here/).waitFor();
    // Native-looking web view only. Real Android providers are not part of this simulation.
    await prepare.click();
    await save.waitFor();
    const before=state.authRequests;
    await save.click();
    await waitForAndroidFixture(page,"pick");
    const metadata=await page.evaluate(()=>({choices:window.__privateExportAndroidFixture.choices,payloads:window.__privateExportAndroidFixture.payloads.length}));
    assert.equal(metadata.payloads,0,"no export bytes before a location was chosen");
    assert.deepEqual(Object.keys(metadata.choices[0]).sort(),["filename","mime","requestId"]);
    assert.equal(state.authRequests,before+1,"identity checked again before the picker");
    await page.evaluate(()=>window.__privateExportAndroidFixture.finish("selected"));
    await panel.getByText(/Saved to the location you chose/).waitFor();
    assert.equal(state.authRequests,before+2,"identity checked again after the picker");
    const payload=await page.evaluate(()=>window.__privateExportAndroidFixture.payloads[0]);
    const json=JSON.parse(payload.content);
    assert.equal(json.daily_progress.length,431);
    assert.equal(json.on_device_habit_amounts.source,"this Android app, this account");
    assert.equal(json.on_device_habit_amounts.amount_logs["2025-01-01"].walk.amount,2.5);
    assert.equal(json.on_device_habit_amounts.amount_logs["2025-01-02"].walk.amount,null);
    for (const excluded of ["synthetic-table-token","other-person-note","other-account-local-secret","synthetic-routine-only-key",OTHER])
      assert.ok(!payload.content.includes(excluded),excluded);
    assert.equal(state.downloads.length,0,"native route never falls back to a browser Blob download");

    await prepare.click();await save.click();
    await waitForAndroidFixture(page,"pick");
    await page.evaluate(()=>window.__privateExportAndroidFixture.finish("cancelled"));
    await panel.getByText("Save canceled. No export was written.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.__privateExportAndroidFixture.payloads.length),1);

    await prepare.click();await save.click();
    await waitForAndroidFixture(page,"pick");
    state.mode="foreign-auth";
    await page.evaluate(()=>window.__privateExportAndroidFixture.finish("selected"));
    await panel.getByText(/may contain an empty or incomplete file/).waitFor();
    assert.equal(await page.evaluate(()=>window.__privateExportAndroidFixture.payloads.length),1,"foreign session at return cannot send private bytes");
    state.mode="ok";

    await prepare.click();await save.click();
    await waitForAndroidFixture(page,"pick");
    await page.evaluate(()=>{window.__privateExportAndroidFixture.response="incomplete";window.__privateExportAndroidFixture.finish("selected");});
    await panel.getByText(/may contain an empty or incomplete file/).waitFor();
    assert.equal(await page.evaluate(()=>window.__privateExportAndroidFixture.payloads.length),2,"provider rejection never retries the file");
  });
  await scenario("android-limit",async({panel,page})=>{
    await panel.getByRole("button",{name:"Prepare private JSON"}).click();
    await panel.getByText(/too large for in-app Save As/).waitFor();
    assert.equal(await panel.getByRole("button",{name:"Save as JSON file"}).count(),0);
    assert.equal(await page.evaluate(()=>window.__privateExportAndroidFixture.choices.length),0);
    await panel.getByRole("button",{name:"Prepare daily progress CSV"}).click();
    await panel.getByRole("button",{name:"Save as CSV file"}).waitFor();
  });
  await scenario("android-switch",async({panel,state,page})=>{
    const prepare=panel.getByRole("button",{name:"Prepare private JSON"});
    await prepare.click();
    await panel.getByRole("button",{name:"Save as JSON file"}).click();
    await waitForAndroidFixture(page,"pick");
    await page.evaluate(([key,user])=>{
      const channel=new BroadcastChannel(key);channel.postMessage({event:"SIGNED_IN",session:{user:{id:user,email:"second@example.invalid"}}});channel.close();
    },[STORAGE_KEY,OTHER]);
    await waitForAndroidFixture(page,"cancel");
    await page.evaluate(()=>window.__privateExportAndroidFixture.finish("selected"));
    assert.equal(await page.evaluate(()=>window.__privateExportAndroidFixture.payloads.length),0,"late picker callback cannot send an old session’s data");
    assert.equal(state.downloads.length,0);
  });
  await scenario("native",async({panel,state})=>{
    await panel.getByText(/open PlushLife in your phone’s browser/).waitFor();
    assert.equal(await panel.getByRole("button",{name:/Prepare/}).count(),0);
    assert.equal(state.exportQueries.length,0);
  });
}finally{await browser.close();server.close();}
