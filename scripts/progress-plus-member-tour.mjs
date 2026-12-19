import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {chromium} from "playwright";
import {fixtures,serveWww,answerSupabase,keepRealtimeLocal,SUPABASE_HOST,session,STORAGE_KEY,USER_ID} from "./screen-tour.mjs";
import {PLUS_TESTER_EMAILS} from "../src/plush-gold.js";
import {habitWeekDates} from "../src/habit-studio-week.mjs";
import {completedWeekRange} from "../src/progress-member-model.mjs";

const output=process.argv[3]||null;
if(output)fs.mkdirSync(output,{recursive:true});
const www=path.resolve(process.argv[2]||"www");
const files=fs.readdirSync(path.join(www,"assets","chunks"))
  .filter(name=>name.endsWith(".js")&&fs.readFileSync(path.join(www,"assets","chunks",name),"utf8").includes(PLUS_TESTER_EMAILS[0]));
assert.ok(files.length,"synthetic launcher can replace the locally built test roster; no real email sent or used as fixture");
const syntheticEmail="plus-tester@example.invalid";
const orig=await serveWww();
const base="http://127.0.0.1:"+orig.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const shift=(key,delta)=>{const d=new Date(key+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10);};
async function scenario(mode){
  const cardWidth=mode==="normal"?320:390;
  const context=await browser.newContext({viewport:{width:cardWidth,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  const errors=[],writes=[],analytics=[],monthAnalytics=[];
  const actor=session();
  const data=fixtures({dark_mode:mode==="sparse"});
  const originalToday=data.daily_progress.at(-1);
  const today=originalToday.progress_date;
  const week=habitWeekDates(today)[0];
  if(mode!=="normal")actor.user.email=syntheticEmail;
  const parts=actor.access_token.split(".");
  parts[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(parts[1],"base64url")),email:actor.user.email})).toString("base64url");
  actor.access_token=parts.join(".");
  const deep=mode.startsWith("dive-");
  const range=completedWeekRange(today,mode==="dive-full"?24:2), read=data.tracker_tasks.find(task=>task.task_key==="tour-read");
  assert.ok(read);
  if(deep||mode==="member")read.detail="[[plushlist-habit:build]]";
  if(mode==="member"){read.reminder_time="08:00:00";originalToday.completed_keys=[read.task_key];}
  data.daily_progress=range.blocks.flatMap(block=>Array.from({length:mode==="sparse"?1:4},(_,i)=>({
    user_id:USER_ID,progress_date:shift(block.start,i),completed_keys:mode==="dive-full"&&i>1?["tour-water"]:[read.task_key],updated_at:shift(block.start,i)+"T20:00:00Z"
  })));
  data.daily_progress.push(originalToday);
  const saved="Keep evenings easy.";
  data.weekly_intentions=[{user_id:USER_ID,week_start:week,body:saved}];
  data.rest_days=range.blocks.map(block=>({user_id:USER_ID,rest_date:shift(block.start,6)}));
  const hasMember=mode==="member"||mode==="sparse"||deep;
  data.entitlements=hasMember?[{provider:"google_play",product_id:"plushlife_plus:plus-monthly",status:"active",
    expires_at:"2099-01-01T00:00:00Z",last_verified_at:new Date().toISOString()}]:[];
  await context.addInitScript(({actor,key,week})=>{
    localStorage.setItem(key,JSON.stringify(actor));
    localStorage.setItem("plushlife:weekly-kickoff-done:"+week,"1");
    localStorage.setItem("plushlife:weekly-kickoff-done:"+week+":"+actor.user.id,"1");
  },{actor,key:STORAGE_KEY,week});
  await keepRealtimeLocal(context);
  await context.route("**/*",route=>{
    const request=route.request(),url=new URL(request.url());
    const filename=url.pathname.split("/").at(-1);
    if(request.url().startsWith(base)){
      if(mode!=="normal"&&files.includes(filename)){
        const source=fs.readFileSync(path.join(www,"assets","chunks",filename),"utf8").replaceAll(PLUS_TESTER_EMAILS[0],syntheticEmail);
        return route.fulfill({contentType:"text/javascript",body:source});
      }
      return route.continue();
    }
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    if(url.pathname.startsWith("/auth/v1/")&&request.method()!=="OPTIONS"){
      return route.fulfill({json:url.pathname.includes("/token")?actor:actor.user,headers:{"access-control-allow-origin":"*"}});
    }
    if(!["GET","HEAD","OPTIONS"].includes(request.method()))writes.push(url.pathname);
    const table=url.pathname.split("/").at(-1);
    if(request.method()==="GET"&&["daily_progress","rest_days"].includes(table)&&url.searchParams.has("limit")&&Number(url.searchParams.get("limit"))>100&&Number(url.searchParams.get("limit"))<160){
      const field=table==="rest_days"?"rest_date":"progress_date", limits=url.searchParams.getAll(field);
      const lower=limits.find(v=>v.startsWith("gte."))?.slice(4),upper=limits.find(v=>v.startsWith("lte."))?.slice(4);
      assert.ok(lower&&upper===today&&url.searchParams.get("user_id")==="eq."+USER_ID);
      monthAnalytics.push(table);
      return route.fulfill({json:data[table].filter(row=>row[field]>=lower&&row[field]<=upper),headers:{"access-control-allow-origin":"*"}});
    }
    if(request.method()==="GET"&&["57","169"].includes(url.searchParams.get("limit"))){
      const own=url.searchParams.get("user_id")==="eq."+USER_ID;
      const field=table==="rest_days"?"rest_date":"progress_date";
      const limits=url.searchParams.getAll(field);
      const lower=limits.find(v=>v.startsWith("gte."))?.slice(4),upper=limits.find(v=>v.startsWith("lte."))?.slice(4);
      assert.ok(own&&lower&&upper);
      analytics.push(table);
      return route.fulfill({json:data[table].filter(row=>row[field]>=lower&&row[field]<=upper),headers:{"access-control-allow-origin":"*"}});
    }
    return answerSupabase(route,data);
  });
  const p=await context.newPage();
  p.setDefaultTimeout(12000);
  p.on("pageerror",e=>errors.push(e.message));
  try{
    await p.goto(base+"?view=progress");
    const page=p.locator(".pl-progress-notebook");
    await page.getByRole("heading",{name:"My progress"}).waitFor();
    const act=name=>page.getByRole("button",{name,exact:true});
    if(!hasMember){
      const sample=page.getByRole("region",{name:"Deep Dive"});
      await sample.getByText(/sample data/i).waitFor();
      assert.equal(await act("Open What helped?").count(),0);
      assert.equal(await act("Open Habit Deep Dive").count(),0);
      await act("Preview Deep Dive").press("Enter");
      await act("See Plus").press("Enter");
      await page.getByRole("heading",{name:"Compare Free & Plus"}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Buy|Subscribe/}).count(),0);
      await act("Keep using Free").press("Enter");
      assert.equal(analytics.length,0);
      assert.equal(monthAnalytics.length,0,"free users see a sample, not personal analytics");
      assert.equal(await page.getByRole("group",{name:"Deep Dive tools"}).count(),0);
      assert.equal(await page.locator(".pl-notebook-tools").count(),0);
    }else{
      await act("Open Deep Dive").waitFor();
      assert.equal(analytics.length,0,"member opt-in comes before extra private reads");
      assert.equal(await act("Preview Deep Dive").count(),0);
      await act("Open Deep Dive").click();
      const deepDive=page.getByRole("region",{name:"PlushLife Plus insights"});
      await deepDive.getByRole("heading",{name:"Month to month"}).waitFor();
      await deepDive.getByRole("list",{name:"Days with a saved checkmark by month"}).waitFor();
      await deepDive.getByText("Based on your habits’ current reminder times, not when you checked them off.").waitFor();
      assert.deepEqual(monthAnalytics.sort(),["daily_progress","rest_days"]);
      if(mode==="member"){
        const trends=deepDive.locator("article").filter({has:p.getByRole("heading",{name:"Habit trends"})});
        const timed=deepDive.locator("article").filter({has:p.getByRole("heading",{name:"Time of day"})});
        await trends.getByText(read.task,{exact:true}).waitFor();
        assert.match(await timed.getByRole("listitem").filter({hasText:"Morning"}).innerText(),/Morning\s+[1-9]/);
      }
      const tools=deepDive.getByRole("group",{name:"Deep Dive tools"});
      assert.deepEqual(await tools.getByRole("button").allTextContents(),["Habits & trends","My story","Care areas"]);
      assert.equal(await page.locator(".pl-notebook-tools").count(),0);
      if(mode==="member"){
        await tools.getByRole("button",{name:"My story"}).press("Enter");
        await deepDive.getByText(/THIS WEEK IN ONE GLANCE/).waitFor();
        assert.equal(await deepDive.getByRole("heading",{name:"Month to month"}).count(),0);
        await tools.getByRole("button",{name:"Care areas"}).press("Enter");
        await deepDive.getByText(/Your rhythm by care area/).waitFor();
        assert.equal(await tools.getByRole("button",{name:"Care areas"}).getAttribute("aria-pressed"),"true");
        await tools.getByRole("button",{name:"Habits & trends"}).press("Enter");
        await deepDive.getByText("More habit patterns",{exact:true}).press("Enter");
        await deepDive.getByText(/Patterns & this week.s direction/).waitFor();
        await deepDive.getByText("More habit patterns",{exact:true}).press("Enter");
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),cardWidth);
      }
      if(output)await deepDive.screenshot({path:output+"/deep-dive-"+mode+".png"});
      await act("Compare").click();
      assert.equal(await act("Compare").getAttribute("aria-pressed"),"true");
      if(deep){
        await act("Open Habit Deep Dive").press("Enter");
        const dive=page.getByRole("region",{name:"Habit Deep Dive"});
        await dive.getByRole("heading",{name:"Habit Deep Dive"}).waitFor();
        assert.deepEqual(analytics,[],"need to deliberately choose a habit");
        assert.deepEqual(await dive.getByRole("option").allTextContents(),["Select a habit","Read a few pages"]);
        await dive.getByRole("combobox",{name:"Choose a habit"}).selectOption("tour-read");
        await dive.getByText(/Last 2 complete weeks vs/).waitFor();
        await dive.getByText(/These are counts of recorded days/).waitFor();
        assert.equal(await dive.getByRole("button",{name:"12 weeks",exact:true}).isEnabled(),mode==="dive-full");
        if(mode==="dive-full"){
          await dive.getByRole("button",{name:"12 weeks",exact:true}).press("Enter");
          await dive.getByText(/Last 12 complete weeks vs/).waitFor();
          await dive.getByText("24 days checked for this habit",{exact:true}).first().waitFor();
          assert.equal(await dive.getByText("24 days checked for this habit",{exact:true}).count(),2);
          assert.equal(await dive.getByText("48 days with any saved check · 12 rest",{exact:true}).count(),2);
        }
        await dive.getByText("Time of day and Tiny versions",{exact:true}).click();
        await dive.getByText(/Past checkmarks record a date/).waitFor();
        await dive.getByRole("button",{name:"Reflect with a note"}).click();
        await dive.getByRole("textbox",{name:"Note you chose"}).fill("I liked reading with my tea.");
        await dive.getByText(saved,{exact:false}).waitFor();
        assert.match(await dive.getByRole("textbox",{name:"Optional intention template"}).inputValue(),/I liked reading with my tea/);
        await dive.getByRole("button",{name:"Open current intention unchanged"}).click();
        const dialog=p.getByRole("dialog",{name:"My weekly intention"});
        await dialog.waitFor();
        assert.equal(await dialog.getByRole("textbox",{name:"Weekly intention"}).inputValue(),saved);
        await dialog.getByRole("button",{name:"Cancel",exact:true}).press("Enter");
        await dialog.waitFor({state:"hidden"});
        await dive.getByRole("button",{name:"Keep everything as it is"}).click();
        assert.equal(await dive.getByRole("textbox",{name:"Note you chose"}).count(),0);
      }else{
      await act("Open What helped?").press("Enter");
      if(mode==="sparse"){
        await page.getByRole("heading",{name:"Nothing to compare yet"}).waitFor();
        assert.equal(await act("Review a weekly cue").count(),0);
        await act("See my free history").press("Enter");
        assert.equal(await page.locator(".pl-notebook-history").evaluate(el=>el.open),true);
      }else{
        await page.getByRole("heading",{name:read.task+" showed up often",exact:true}).waitFor();
        await act("Review a weekly cue").press("Enter");
        await page.getByRole("region",{name:"PlushLife Plus insights"}).getByText(saved,{exact:true}).waitFor();
        const current=page.getByRole("textbox",{name:"Suggested wording"});
        assert.match(await current.inputValue(),/Read a few pages/);
        assert.ok(await current.evaluate(el=>el.readOnly));
        await act("Open my intention unchanged").press("Enter");
        const dialog=p.getByRole("dialog",{name:"My weekly intention"});
        await dialog.waitFor();
        assert.equal(await dialog.getByRole("textbox",{name:"Weekly intention"}).inputValue(),saved,"handoff keeps existing wording byte for byte");
        await dialog.getByRole("button",{name:"Cancel",exact:true}).press("Enter");
        await dialog.waitFor({state:"hidden"});
        await act("Keep my routine").press("Enter");
        await page.getByRole("heading",{name:"All stays as it was"}).waitFor();
        await act("Look at another range").press("Enter");
        for(const count of [2,4,8])await act(count+" weeks").press("Enter");
        await page.getByText("Not available. Saved checkmarks don’t distinguish versions.",{exact:false}).waitFor();
      }
      }
      assert.deepEqual(analytics.sort(),["daily_progress","rest_days"]);
    }
    if(output)await p.screenshot({path:output+"/plus-"+mode+".png",fullPage:true});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),cardWidth);
    assert.ok(!writes.some(path=>/verify-play-subscription|weekly_intentions|daily_progress|tracker_tasks|rest_days/.test(path)),writes.join(", "));
    assert.deepEqual(errors,[]);
    console.log(mode+": verified access/deliberate bounded reads, free history, no billing or plan write.");
  }finally{await context.close();}
}
try{
  for(const mode of ["normal","unsubscribed","member","sparse","dive-full","dive-limited"])await scenario(mode);
}finally{await browser.close();orig.close();}
