import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixtures, session, serveWww, answerSupabase, keepRealtimeLocal, USER_ID, STORAGE_KEY, SUPABASE_HOST } from "./screen-tour.mjs";
const S=await serveWww();
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  const ctx=await browser.newContext({viewport:{width:320,height:540}, timezoneId:"UTC",serviceWorkers:"block",isMobile:true,hasTouch:true});
  if(process.env.DAILY_REFLECTION_ANDROID==="1") await ctx.addInitScript(()=>{
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",isPluginAvailable:()=>false,Plugins:{}};
  });
  const at=new Date("2026-12-20T14:00:00Z");
  await ctx.clock.install({time:at});
  const authFor=(id,email)=>{
    const a=session();
    a.user={...a.user,id,email};
    a.expires_at+=7*86400;
    a.access_token=a.access_token.split(".")[0]+"."+Buffer.from(JSON.stringify({sub:id,role:"authenticated",aud:"authenticated",exp:a.expires_at})).toString("base64url")+".tour";
    return a;
  };
  let auth=authFor(USER_ID,"tour@example.invalid");
  await ctx.addInitScript(([key,value])=>localStorage.setItem(key,value),[STORAGE_KEY,JSON.stringify(auth)]);
  const data=fixtures({timezone:"UTC"});
  // The browser clock is fixed; keep check-in history relative to that clock,
  // not the runner's wall date (which can otherwise seed a row for today).
  data.daily_check_ins=data.daily_check_ins.map((row,index)=>{
    const checkDate=new Date(at.getTime()-(index+1)*86400000).toISOString().slice(0,10);
    return {...row,check_date:checkDate,created_at:checkDate+"T09:00:00Z"};
  });
  // Keep the account-switch celebration scenario reproducible after the
  // runner's real calendar moves on from the fixed test date.
  data.daily_progress=data.daily_progress.filter(row=>row.progress_date!=="2026-12-22");
  data.daily_progress.push({user_id:USER_ID,progress_date:"2026-12-22",completed_keys:data.tracker_tasks.map(task=>task.task_key),updated_at:"2026-12-22T13:59:00Z"});
  const other="00000000-0000-4000-8000-000000000002";
  const otherAuth=authFor(other,"other@example.invalid");
  data.app_preferences.push({...data.app_preferences[0],user_id:other});
  data.tracker_profiles.push({...data.tracker_profiles[0],user_id:other,display_name:"Other"});
  let failRead=true,failSave=true,writes=[],delayOneSave=false,releaseOldSave;
  let restRows=[{rest_date:"2026-12-23"}], failRest=true, failLeave=true;
  await keepRealtimeLocal(ctx);
  await ctx.route("https://"+SUPABASE_HOST+"/**", async r=>{
    const req=r.request(),url=new URL(req.url()),table=url.pathname.split("/")[3],method=req.method();
    const json=(res,status=200)=>r.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(res)});
    if(url.pathname.startsWith("/auth/v1/user"))return json(auth.user);
    if(url.pathname.startsWith("/auth/v1/token"))return json(auth);
    if(table==="daily_check_ins"&&method==="GET"&&url.searchParams.get("check_date")?.startsWith("eq.")) {
      if(failRead){failRead=false;return json({message:"Temporarily unavailable"},403);}
      const matching=data.daily_check_ins.filter(row=>row.check_date===url.searchParams.get("check_date").slice(3));
      return json(matching);
    }
    if(table==="rest_days"&&method==="GET")return json(restRows);
    if(table==="rest_days"&&method==="POST"){
      const row=req.postDataJSON();
      assert.equal(row.user_id,USER_ID);
      assert.equal(row.rest_date,"2026-12-20");
      if(failRest){failRest=false;return json({message:"Try again"},503);}
      restRows=[...restRows.filter(r=>r.rest_date!==row.rest_date), {rest_date:row.rest_date}];
      return json([],201);
    }
    if(table==="rest_days"&&method==="DELETE"){
      assert.equal(url.searchParams.get("user_id"),"eq."+USER_ID);
      assert.equal(url.searchParams.get("rest_date"),"eq.2026-12-20");
      if(failLeave){failLeave=false;return json({message:"Try again"},503);}
      restRows=restRows.filter(r=>r.rest_date!=="2026-12-20");
      return json([]);
    }
    if(table==="private_notes"&&method==="GET")return json([]);
    if(["daily_check_ins","private_notes"].includes(table)&&method==="POST") {
      const body=req.postDataJSON();writes.push([table,body]);
      if(table==="private_notes"&&failSave){failSave=false;return json({message:"Try again"},403);}
      if(table==="private_notes"&&delayOneSave){delayOneSave=false;await new Promise(resolve=>{releaseOldSave=resolve;});}
      if(table==="daily_check_ins")data.daily_check_ins=[...data.daily_check_ins.filter(row=>row.check_date!==body.check_date||row.user_id!==body.user_id),body];
      return json([],201);
    }
    return answerSupabase(r,data);
  });
  const tab=await ctx.newPage();await tab.goto("http://127.0.0.1:"+S.address().port+"?view=today");
  const flow=tab.getByRole("dialog").filter({has:tab.locator("#pl-daily-title")});
  const button=name=>flow.getByRole("button",{name,exact:true});
  await flow.getByRole("heading",{name:"How are you feeling today?"}).waitFor();
  await button("Retry loading your mood").waitFor();
  assert.equal(await button("Calm").isDisabled(),true,"failed reads cannot overwrite mood");
  await button("Retry loading your mood").click();
  await button("Calm").waitFor();
  await tab.addStyleTag({content:"html{font-size:140%}"});
  assert.ok((await flow.boundingBox()).width<=320,"fits a narrow screen at large text");
  await button("Not now").click();
  await flow.waitFor({state:"hidden"});
  const nav=tab.getByRole("navigation").filter({has:tab.getByRole("button",{name:"Today",exact:true})});
  await nav.getByRole("button",{name:"Care",exact:true}).click();
  await nav.getByRole("button",{name:"Today",exact:true}).click();
  assert.equal(await flow.count(),0,"switching app tabs does not count as a new visit");
  await tab.evaluate(()=>{
    Object.defineProperty(document,"visibilityState",{configurable:true,value:"hidden"});
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document,"visibilityState",{configurable:true,value:"visible"});
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.visibilityState;
  });
  await flow.waitFor();
  await button("Not now").click();
  await tab.reload();
  await flow.waitFor();
  await button("Calm").click();
  assert.equal(writes.length,0,"choosing does not write until Continue");
  await button("Continue").click();
  const note=flow.getByRole("textbox",{name:"Private journal entry"});await note.waitFor();
  assert.equal(writes[0][0],"daily_check_ins");
  assert.equal(writes[0][1].user_id,USER_ID);
  assert.equal(writes[0][1].check_date,"2026-12-20");
  assert.equal(writes[0][1].energy,null,"new mood must not infer energy");
  await note.fill("Keep this unfinished draft.");
  await button("Browse prompts").click();
  const list=flow.getByRole("group",{name:"Choose a prompt"});
  await list.getByRole("button").nth(1).click();
  assert.equal(await note.inputValue(),"Keep this unfinished draft.");
  await tab.setViewportSize({width:320,height:360});
  await button("Save journal").click();
  await flow.getByRole("alert").filter({hasText:"draft is still here"}).waitFor();
  assert.equal(await note.inputValue(),"Keep this unfinished draft.");
  await button("Save journal").click();
  await flow.waitFor({state:"hidden"});
  assert.equal(writes[2][0],"private_notes");
  assert.equal(writes[2][1].user_id,USER_ID);
  await tab.reload();await tab.getByRole("button",{name:/Daily check-in/}).waitFor();
  assert.equal(await flow.count(),0,"does not automatically repeat on same day");
  await tab.getByRole("button",{name:/Daily check-in/}).click();
  await button("Not now").click();await flow.waitFor({state:"hidden"});
  assert.equal(await tab.getByRole("button",{name:/Day size|Energy and support/}).count(),0,"no standalone controls on Today");
  const launch=()=>tab.getByRole("button",{name:"Daily check-in",exact:true}).click();
  await launch();
  const chooseSize=id=>flow.locator('[data-plushlife-day-type='+id+']').click();
  const retryDay=tab.getByRole("button",{name:"Retry saving day size",exact:true});
  await chooseSize("rest");
  await retryDay.waitFor();
  assert.deepEqual(restRows,[{rest_date:"2026-12-23"}]);
  await tab.reload();
  await launch();
  await flow.getByText("Day size · Save incomplete",{exact:true}).waitFor();
  await retryDay.click();
  await flow.getByRole("button",{name:"Rest",exact:true,pressed:true}).waitFor();
  assert.deepEqual(restRows,[{rest_date:"2026-12-23"},{rest_date:"2026-12-20"}]);
  await chooseSize("full");
  await retryDay.waitFor();
  await tab.reload();
  await launch();
  await flow.getByText("Day size · Save incomplete",{exact:true}).waitFor();
  await retryDay.click();
  await flow.getByRole("button",{name:"Full",exact:true,pressed:true}).waitFor();
  assert.deepEqual(restRows,[{rest_date:"2026-12-23"}]);
  // Size first, then mood, must advance without Continue.
  await button("Calm").click();
  await note.waitFor();
  await flow.getByText("OPTIONAL",{exact:true}).waitFor();
  await button("Skip journal").click();
  await flow.waitFor({state:"hidden"});
  await launch();
  const beforeBoth=writes.length;
  await button("Happy").click();
  await chooseSize("soft");
  await note.waitFor();
  assert.equal(writes.length,beforeBoth+1,"combined choices use one check-in write");
  assert.equal(writes.at(-1)[1].day_type,"soft");
  assert.ok(writes.at(-1)[1].mood);
  await note.fill("Save me on the old day only.");
  delayOneSave=true;
  await button("Save journal").click();
  for(let i=0;!releaseOldSave&&i<40;i++)await new Promise(resolve=>setTimeout(resolve,25));
  assert.equal(typeof releaseOldSave,"function","the old date save is in flight");
  await ctx.clock.setSystemTime(new Date("2026-12-22T14:00:00Z"));
  await tab.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await flow.getByRole("heading",{name:"How are you feeling today?"}).waitFor();
  await button("Continue with Soft").waitFor();
  releaseOldSave();
  await button("Skip mood").click();
  await note.waitFor();
  assert.equal(await note.inputValue(),"","the old save cannot fill the new day");
  assert.equal(writes.at(-1)[1].note_date,"2026-12-20");
  await note.fill("Do not show this to the next account.");
  delayOneSave=true;releaseOldSave=null;
  await button("Save journal").click();
  for(let i=0;!releaseOldSave&&i<40;i++)await new Promise(resolve=>setTimeout(resolve,25));
  assert.equal(typeof releaseOldSave,"function","a save is outstanding during the account switch");
  auth=otherAuth;
  await tab.evaluate(([key,value])=>{
    localStorage.setItem(key,JSON.stringify(value));
    const channel=new BroadcastChannel(key);channel.postMessage({event:"SIGNED_IN",session:value});channel.close();
  },[STORAGE_KEY,auth]);
  await flow.getByRole("heading",{name:"How are you feeling today?"}).waitFor();
  await button("Continue").waitFor();
  assert.equal(await tab.getByRole("button",{name:"Close celebration",exact:true}).count(),0,"the previous account’s queued celebration cannot open for the new account");
  assert.equal(await button("Continue with Soft").count(),0);
  releaseOldSave();
  await button("Skip mood").click();
  await note.waitFor();
  assert.equal(await note.inputValue(),"","an old account's save cannot fill the next account's private journal");
  assert.equal(writes.at(-1)[1].user_id,USER_ID);
  await tab.keyboard.press("Escape"); await flow.waitFor({state:"hidden"});
  console.log("Daily reflection: narrow and short fit, failed/empty reads, private retry, browse, return/reload until saved, rollover, account switch.");
} finally { await browser.close(); S.close(); }
