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
  const storyFixture=mode==="story"||mode==="context";
  const cardWidth=["normal","context","sparse"].includes(mode)?320:390;
  const context=await browser.newContext({viewport:{width:cardWidth,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  const errors=[],writes=[],analytics=[],monthAnalytics=[],moodReads=[];
  const actor=session();
  const data=fixtures({dark_mode:mode==="sparse",...(storyFixture?{appearance_theme:"garden"}:{})});
  const originalToday=data.daily_progress.at(-1);
  const today=originalToday.progress_date;
  const week=habitWeekDates(today)[0];
  if(mode!=="normal")actor.user.email=syntheticEmail;
  if(storyFixture)actor.user.created_at=shift(today,-180)+"T12:00:00Z";
  const parts=actor.access_token.split(".");
  parts[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(parts[1],"base64url")),email:actor.user.email})).toString("base64url");
  actor.access_token=parts.join(".");
  const deep=mode.startsWith("dive-");
  const range=completedWeekRange(today,mode==="dive-full"?24:2), read=data.tracker_tasks.find(task=>task.task_key==="tour-read");
  assert.ok(read);
  if(mode==="dive-full")read.created_at=shift(today,-180)+"T12:00:00Z";
  if(deep||mode==="member")read.detail="[[plushlist-habit:build]]";
  if(mode==="member"){read.reminder_time="08:00:00";originalToday.completed_keys=[read.task_key];}
  data.daily_progress=range.blocks.flatMap(block=>Array.from({length:mode==="sparse"?1:4},(_,i)=>({
    user_id:USER_ID,progress_date:shift(block.start,i),completed_keys:mode==="dive-full"&&i>1?["tour-water"]:[read.task_key],updated_at:shift(block.start,i)+"T20:00:00Z"
  })));
  data.daily_progress.push(originalToday);
  const saved="Keep evenings easy.";
  data.weekly_intentions=[{user_id:USER_ID,week_start:week,body:saved}];
  data.rest_days=range.blocks.map(block=>({user_id:USER_ID,rest_date:shift(block.start,6)}));
  const hasMember=mode==="member"||mode==="sparse"||storyFixture||deep;
  if(storyFixture){
    const windows=completedWeekRange(today,8);
    const allDays=windows.blocks.flatMap(block=>Array.from({length:7},(_,i)=>shift(block.start,i)));
    const water=data.tracker_tasks.find(task=>task.task_key==="tour-water");
    assert.ok(water);
    water.detail=read.detail="[[plushlist-habit:build]]";
    data.daily_progress=allDays.map((date,i)=>({user_id:USER_ID,progress_date:date,completed_keys:i%2===0?(i%4===0?[read.task_key,water.task_key]:[water.task_key]):[read.task_key]})).filter((_,i)=>i>=28||i%4!==0);
    for(const [index,date] of allDays.entries())if(index>=28){
      const row=data.daily_progress.find(entry=>entry.progress_date===date);
      if(index%2===0)row.completed_keys.push("sample-tidy-kitchen");
      if(index%4===0)row.completed_keys.push("sample-email");
    }
    data.daily_progress.push(originalToday);
    data.daily_check_ins=allDays.map((date,i)=>({user_id:USER_ID,check_date:date,mood:i%2===0?"calm":"tired",energy:i%4<2?"low":"steady",capacity:i%4<2?"low":"medium"}));
    if(mode==="context"){
      for(let i=28;i<allDays.length;i++){
        const day=allDays[i],row=data.daily_progress.find(r=>r.progress_date===day),check=data.daily_check_ins.find(r=>r.check_date===day);
        if(i>=43){check.mood=null;check.energy=null;continue;}
        const group=i<36,marked=i<34||i>=36&&i<39;
        check.mood=group?"happy":"tired";check.energy=group?"steady":"low";
        row.completed_keys=[...(marked?[read.task_key]:[]),...(i%2===0?[water.task_key]:[])];
      }
    }
    data.care_session_logs=allDays.filter((_,i)=>i%3===0).map(date=>({user_id:USER_ID,check_date:date,session_kind:"care",completed_at:date+"T16:00:00Z",outcome:"helped"}));
    data.rest_days=allDays.filter((_,i)=>i<28&&i%8===0).map(date=>({user_id:USER_ID,rest_date:date}));
  }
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
    const selected=url.searchParams.get("select");
    if(request.method()==="GET"&&["user_id,check_date,mood,energy,capacity","user_id,check_date,session_kind,completed_at,outcome"].includes(selected)){
      assert.equal(url.searchParams.get("user_id"),"eq."+USER_ID);
      assert.ok(url.searchParams.getAll("check_date").every(value=>/^(gte|lte)\./.test(value)));
      assert.ok(!/note|journal/.test(selected));
      moodReads.push(table);
      const dateBounds=url.searchParams.getAll("check_date");
      const lo=dateBounds.find(value=>value.startsWith("gte.")).slice(4),hi=dateBounds.find(value=>value.startsWith("lte.")).slice(4);
      return route.fulfill({json:(data[table]||[]).filter(row=>row.check_date>=lo&&row.check_date<=hi),headers:{"access-control-allow-origin":"*"}});
    }
    if(request.method()==="GET"&&["daily_progress","rest_days"].includes(table)&&url.searchParams.has("limit")&&Number(url.searchParams.get("limit"))>100&&Number(url.searchParams.get("limit"))<160&&url.searchParams.getAll(table==="rest_days"?"rest_date":"progress_date").includes("lte."+today)){
      const field=table==="rest_days"?"rest_date":"progress_date", limits=url.searchParams.getAll(field);
      const lower=limits.find(v=>v.startsWith("gte."))?.slice(4),upper=limits.find(v=>v.startsWith("lte."))?.slice(4);
      assert.ok(lower&&upper===today&&url.searchParams.get("user_id")==="eq."+USER_ID);
      monthAnalytics.push(table);
      return route.fulfill({json:data[table].filter(row=>row[field]>=lower&&row[field]<=upper),headers:{"access-control-allow-origin":"*"}});
    }
    if(request.method()==="GET"&&["57","113","169"].includes(url.searchParams.get("limit"))){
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
      const entry=act("Preview Deep Dive, Plus");
      assert.equal(await entry.evaluate(button=>Boolean(button.compareDocumentPosition(document.querySelector(".pl-glance-month-primary"))&Node.DOCUMENT_POSITION_FOLLOWING)),true,"Deep Dive is before the monthly calendar in reading order");
      await entry.press("Enter");
      const sample=page.getByRole("region",{name:"Deep Dive example"});
      await sample.getByText(/sample data/i).waitFor();
      const plusShortcut=act("Explore Plus");
      await plusShortcut.click();
      const plusSheet=page.getByRole("dialog",{name:"About PlushLife Plus"});
      await plusSheet.getByText(/handled in the Android app/).waitFor();
      assert.equal(await plusSheet.getByRole("button",{name:/Restore purchase|Buy|Subscribe/}).count(),0);
      await plusSheet.getByRole("button",{name:"Close Plus plans"}).click();
      await plusSheet.waitFor({state:"hidden"});
      await plusShortcut.evaluate(button=>new Promise((resolve,reject)=>requestAnimationFrame(()=>document.activeElement===button?resolve():reject(new Error("Plus sheet did not restore focus")))));
      assert.equal(await act("Open What helped?").count(),0);
      assert.equal(await act("Open Habit Deep Dive").count(),0);
      await act("Try a sample week").press("Enter");
      await sample.getByText("Reading was checked off on 4 days.",{exact:false}).waitFor();
      assert.equal(await sample.getByText("Notice your rhythm",{exact:true}).count(),0);
      assert.ok((await sample.locator(".pl-felt-dive-expanded").innerText()).trim().split(/\s+/).length <= 47,"sample stays compact");
      if(output&&mode==="normal") await sample.screenshot({path:output+"/PlushLife - Short Plus preview.png",animations:"disabled"});
      assert.equal(await sample.getByRole("button",{name:/Explore Plus|See Plus|About PlushLife Plus/}).count(),1,"the example shares one Plus entry");
      await act("See my activity history").press("Enter");
      const historyTitle=page.getByRole("heading",{name:"Activity history",level:1,exact:true});
      await historyTitle.waitFor();
      await historyTitle.evaluate(heading=>new Promise((resolve,reject)=>requestAnimationFrame(()=>heading===document.activeElement?resolve():reject(new Error("Activity history heading must take focus")))));
      await act("Back to Progress").press("Enter");
      await entry.evaluate(button=>new Promise((resolve,reject)=>requestAnimationFrame(()=>button===document.activeElement?resolve():reject(new Error("Back should restore the Deep Dive entry")))));
      assert.equal(analytics.length,0);
      assert.equal(monthAnalytics.length,0,"free users see a sample, not personal analytics");
      assert.equal(await page.getByRole("group",{name:"Deep Dive tools"}).count(),0);
      assert.equal(await page.locator(".pl-notebook-tools").count(),0);
      assert.equal(moodReads.length,0,"free users do not read any Story check-in fields");
    }else{
      await page.getByRole("group",{name:"Progress views"}).getByRole("button",{name:"Habits",exact:true}).waitFor();
      assert.equal(analytics.length,0,"member opt-in comes before extra private reads");
      assert.equal(await act("Preview Deep Dive, Plus").count(),0);
      await page.getByRole("group",{name:"Progress views"}).getByRole("button",{name:"Habits",exact:true}).click();
      assert.equal(await page.getByRole("region",{name:"PlushLife Plus insights"}).count(),0,"Habits remains a basic Progress destination");
      await act("Open Deep Dive, Plus").click();
      const deepDive=page.getByRole("region",{name:"PlushLife Plus insights"});
      await deepDive.getByRole("heading",{name:"Month to month"}).waitFor();
      await deepDive.getByRole("list",{name:"Days with a saved checkmark by month"}).waitFor();
      await deepDive.getByText("What am I seeing?",{exact:true}).click();
      await deepDive.getByText(/A missing checkmark isn’t a failed day/).waitFor();
      if(mode==="sparse")assert.equal(await deepDive.getByRole("heading",{name:"Time of day"}).count(),0);
      if(mode==="member")await deepDive.getByText("Based on your habits’ current reminder times, not when you checked them off.").waitFor();
      assert.deepEqual(monthAnalytics.sort(),["daily_progress","rest_days"]);
      if(mode==="context"){
        const nav=deepDive.getByRole("group",{name:"Deep Dive tools"});
        await nav.getByRole("button",{name:"Mood & habits"}).click();
        const panel=deepDive.getByRole("region",{name:"Mood and habit comparison"});
        await panel.getByRole("button",{name:"Use my check-ins"}).waitFor();
        assert.deepEqual(moodReads,[]);
        await panel.getByRole("combobox",{name:"Habit",exact:true}).selectOption("tour-read");
        await panel.getByRole("button",{name:"Use my check-ins"}).click();
        await panel.getByText("6 of 8 days",{exact:true}).waitFor();
        await panel.getByText("3 of 7 days",{exact:true}).waitFor();
        assert.deepEqual(moodReads,["daily_check_ins"],"does not read care, journal, or off-owner check-ins");
        if(output)await p.screenshot({path:output+"/Built - Mood and habits.png",animations:"disabled"});
        await panel.getByText("See the matching dates",{exact:true}).click();
        assert.equal(await panel.locator("time:visible").count(),6);
        await panel.getByRole("button",{name:"Show all 15 days"}).click();
        assert.equal(await panel.locator("time:visible").count(),15);
        if(output)await p.screenshot({path:output+"/Built - Habit context dates.png",animations:"disabled"});
        await panel.getByText("What am I seeing?",{exact:true}).click();
        await panel.getByText(/logs don’t say which came first/).waitFor();
        await panel.getByRole("button",{name:"Energy",exact:true}).click();
        await panel.getByText("3 of 7 days",{exact:true}).waitFor();
        assert.deepEqual(moodReads,["daily_check_ins"]);
        await panel.getByRole("button",{name:"Other habits",exact:true}).click();
        await panel.getByRole("combobox",{name:"Compare with"}).waitFor();
        await panel.getByRole("heading",{name:/by other habits$/}).waitFor();
        assert.deepEqual(moodReads,["daily_check_ins"],"habit pairing uses only checklists");
        await panel.getByRole("button",{name:"Mood",exact:true}).click();
        await panel.getByText("6 of 8 days",{exact:true}).waitFor();
        await panel.getByRole("button",{name:"Save as my intention"}).click();
        const intention=p.getByRole("textbox",{name:"Weekly intention"});
        await intention.waitFor();
        assert.match(await intention.inputValue(),/Keep evenings easy\.[\s\S]*reading one page/i);
        assert.ok(!writes.some(url=>url.endsWith("/weekly_intentions")));
        await p.getByRole("button",{name:"Cancel",exact:true}).filter({visible:true}).first().click();
        await p.getByRole("button",{name:"Discard draft",exact:true}).click();
        await p.goto(base+"?view=progress");
        await page.getByRole("group",{name:"Progress views"}).getByRole("button",{name:"Habits",exact:true}).click();
        assert.equal(await page.getByRole("region",{name:"PlushLife Plus insights"}).count(),0,"Habits remains a basic Progress destination");
        await act("Open Deep Dive, Plus").click();
        await deepDive.getByRole("group",{name:"Deep Dive tools"}).getByRole("button",{name:"Mood & habits"}).click();
        await panel.getByRole("button",{name:"Turn off check-in insights"}).waitFor();
        await panel.getByRole("combobox",{name:"Habit",exact:true}).selectOption("tour-read");
        await panel.getByText("6 of 8 days",{exact:true}).waitFor();
        await panel.getByRole("button",{name:"Turn off check-in insights"}).click();
        await panel.getByRole("button",{name:"Use my check-ins"}).waitFor();
        assert.equal(await panel.getByText("6 of 8 days",{exact:true}).count(),0);
        await p.goto(base+"?view=progress");
        await page.getByRole("group",{name:"Progress views"}).getByRole("button",{name:"Habits",exact:true}).click();
        assert.equal(await page.getByRole("region",{name:"PlushLife Plus insights"}).count(),0,"Habits remains a basic Progress destination");
        await act("Open Deep Dive, Plus").click();
        await deepDive.getByRole("group",{name:"Deep Dive tools"}).getByRole("button",{name:"Mood & habits"}).click();
        await panel.getByRole("button",{name:"Use my check-ins"}).waitFor();
        assert.equal(await panel.getByText("6 of 8 days",{exact:true}).count(),0,"revocation survives reload");
        assert.ok(!writes.some(url=>url.endsWith("/weekly_intentions")));
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),cardWidth);
        assert.deepEqual(errors,[]);
        console.log("context: 320px mood checkoff groups, actual dates, evidence, owner consent and no automatic writes verified.");
        return;
      }
      if(mode==="story"){
        const tools=deepDive.getByRole("group",{name:"Deep Dive tools"});
        await tools.getByRole("button",{name:"Weekly recap",exact:true}).click();
        const story=p.getByRole("region",{name:"My Story analytics"});
        await story.getByRole("heading",{name:"Here’s your week"}).waitFor();
        await story.getByText("Try next",{exact:true}).waitFor();
        await story.getByRole("heading",{name:"By the numbers"}).waitFor();
        await story.getByRole("heading",{name:"Week by week"}).waitFor();
        assert.equal(await story.locator(".pl-story-dot-pair .pl-story-dots [data-day]").count(),56);
        const recap=story.locator("section").filter({has:p.getByRole("heading",{name:"Here’s your week",exact:true})});
        assert.equal(await recap.locator(".pl-week-recap-dots [data-day]").count(),7);
        assert.equal(await recap.locator(".pl-week-recap-mood").count(),0);
        await recap.getByLabel("See dates · Last completed week",{exact:true}).click();
        await recap.getByRole("button",{name:"Show all 7 dates"}).click();
        assert.equal(await recap.locator("time[datetime]").count(),7);
        await recap.getByRole("button",{name:"Try a Tiny version"}).click();
        await recap.getByText(/Nothing in your plan changes here/).waitFor();
        assert.equal(moodReads.length,0);
        const ranges=story.getByRole("group",{name:"My Story date range"});
        await ranges.getByRole("button",{name:"8 weeks"}).click();
        await story.getByRole("button",{name:"Use my check-ins"}).waitFor();
        assert.equal(await ranges.getByRole("button",{name:"8 weeks"}).getAttribute("aria-pressed"),"true");
        await ranges.getByRole("button",{name:"12 weeks"}).click();
        await story.getByRole("button",{name:"Use my check-ins"}).waitFor();
        assert.equal(await ranges.getByRole("button",{name:"12 weeks"}).getAttribute("aria-pressed"),"true");
        await ranges.getByRole("button",{name:"4 weeks"}).click();
        await story.getByRole("heading",{name:"Here’s your week"}).waitFor();
        await story.getByText("Try next",{exact:true}).waitFor();
        await story.getByRole("heading",{name:"Week by week"}).waitFor();
        assert.equal(await story.locator(".pl-story-dot-pair .pl-story-dots [data-day]").count(),56);
        if(output){await deepDive.getByRole("heading",{name:"Deep Dive"}).evaluate(el=>{el.closest("section").scrollIntoView({block:"start"});document.activeElement?.blur()});await p.screenshot({path:output+"/PlushLife My Story - Compare weeks.png",animations:"disabled"});}
        if(output){
          await story.getByRole("heading",{name:"Habit pairs"}).evaluate(el=>el.closest("section").scrollIntoView({block:"start"}));
          await p.screenshot({path:output+"/PlushLife My Story - Habit pairs and check-in choice.png",animations:"disabled"});
        }
        await story.getByRole("button",{name:"Use my check-ins"}).click();
        await recap.getByText(/was checked more often on days marked/).waitFor();
        assert.equal(await recap.locator(".pl-week-recap-mood").count(),7);
        await recap.getByLabel("See dates · Mood comparison",{exact:true}).click();
        await recap.locator("details[open] time[datetime]").first().waitFor();
        assert.ok(await recap.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"weekly recap fits narrow phone");
        const energy=story.locator("section").filter({has:p.getByRole("heading",{name:"Habits by energy",exact:true})});
        await energy.getByText("Low energy",{exact:true}).waitFor();
        assert.deepEqual(moodReads.sort(),["care_session_logs","daily_check_ins"]);
        if(output){
          await story.getByRole("heading",{name:"Mood, energy & capacity"}).evaluate(el=>el.closest("section").scrollIntoView({block:"start"}));
          await p.screenshot({path:output+"/PlushLife My Story - Mood distribution.png",animations:"disabled"});
        }
        const taskMood=story.locator("section").filter({has:p.getByRole("heading",{name:"Mood & checkmarks",exact:true})});
        await taskMood.getByText("Calm",{exact:true}).waitFor();
        await taskMood.getByText("Tired",{exact:true}).waitFor();
        const moodBar=taskMood.getByRole("button",{name:"Calm",exact:true});
        await moodBar.click();
        await taskMood.getByText(/typical checkmarks$/).waitFor();
        const dates=taskMood.getByLabel("See dates · Calm");
        await dates.click();
        assert.equal(await taskMood.locator("time:visible").count(),5);
        if(output){
          await taskMood.evaluate(el=>el.scrollIntoView({block:"start"}));
          await p.screenshot({path:output+"/PlushLife My Story - Tasks and mood dates.png",animations:"disabled"});
        }
        await taskMood.getByRole("button",{name:"Show all 14 dates"}).filter({visible:true}).click();
        assert.equal(await taskMood.locator("time:visible").count(),14);
        await dates.click();
        if(output){
          await taskMood.evaluate(el=>el.scrollIntoView({block:"start"}));
          await p.screenshot({path:output+"/PlushLife My Story - Tasks by mood.png",animations:"disabled"});
        }
        await story.getByRole("group",{name:"Check-in metric"}).getByRole("button",{name:"Capacity"}).click();
        await story.getByText(/28 \/ 28 days with capacity logged/).waitFor();
        await story.getByRole("heading",{name:"Care and mood side by side"}).waitFor();
        const comparison=story.locator("section").filter({has:p.getByRole("heading",{name:"Care and mood side by side",exact:true})});
        await comparison.getByText(/^Logged ·/).waitFor();
        await energy.getByLabel("See dates · Low energy",{exact:true}).click();
        assert.ok(await energy.locator("time").count()>0);
        if(output){await energy.getByLabel("See dates · Low energy",{exact:true}).click();await energy.evaluate(el=>el.scrollIntoView({block:"center"}));await p.screenshot({path:output+"/PlushLife My Story - Energy and mood.png",animations:"disabled"});await comparison.evaluate(el=>el.scrollIntoView({block:"start"}));await p.screenshot({path:output+"/PlushLife My Story - Care and mood.png",animations:"disabled"});}
        await story.getByText("How counts work",{exact:false}).click();
        await story.getByText(/No entry does not mean you skipped/).waitFor();
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),cardWidth);
        await story.getByRole("button",{name:"Turn off check-in analysis"}).click();
        await story.getByRole("button",{name:"Use my check-ins"}).waitFor();
        assert.equal(await energy.count(),0);
        assert.equal(moodReads.length,2,"turning off analysis makes no new check-in requests");
        assert.deepEqual(errors,[]);
        assert.ok(!writes.some(path=>path.endsWith("/daily_check_ins")||path.endsWith("/care_session_logs")||path.endsWith("/daily_progress")),writes.join(", "));
        console.log("story: tabs, both compare windows, explicit check-in opt-in, transparent date drilldown, care and privacy verified.");
        return;
      }
      if(mode==="member"){
        const trends=deepDive.locator("article").filter({has:p.getByRole("heading",{name:"Habit trends"})});
        const timed=deepDive.locator("article").filter({has:p.getByRole("heading",{name:"Time of day"})});
        await trends.getByText(read.task,{exact:true}).waitFor();
        assert.match(await timed.getByRole("listitem").filter({hasText:"Morning"}).innerText(),/Morning\s+[1-9]/);
      }
      const tools=deepDive.getByRole("group",{name:"Deep Dive tools"});
      assert.deepEqual(await tools.getByRole("button").allTextContents(),["Weekly recap","Mood & habits","Compare months"]);
      assert.equal(await page.locator(".pl-notebook-tools").count(),0);
      if(mode==="member"){
        await deepDive.getByText("Care areas",{exact:true}).press("Enter");
        await deepDive.getByText(/Your rhythm by care area/).waitFor();
        await tools.getByRole("button",{name:"Compare months"}).press("Enter");
        await deepDive.getByText("Habit patterns",{exact:true}).press("Enter");
        await deepDive.getByText(/Patterns & this week.s direction/).waitFor();
        await tools.getByRole("button",{name:"Compare months"}).press("Enter");
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),cardWidth);
      }
      if(output)await deepDive.screenshot({path:output+"/deep-dive-"+mode+".png"});
      const trendPeriod=deepDive.getByRole("group",{name:"Trend period"});
      assert.deepEqual(await trendPeriod.getByRole("button").allTextContents(),["Months","Weeks"]);
      const months=trendPeriod.getByRole("button",{name:"Months",exact:true});
      const weeks=trendPeriod.getByRole("button",{name:"Weeks",exact:true});
      assert.equal(await months.getAttribute("aria-pressed"),"true");
      assert.equal(await deepDive.getByRole("button",{name:"Compare",exact:true}).count(),0);
      const habitRange=deepDive.getByRole("group",{name:"Habit trend range"});
      const thisMonth=habitRange.getByRole("button",{name:"This month",exact:true});
      const fiveMonths=habitRange.getByRole("button",{name:"Last 5 months",exact:true});
      await fiveMonths.click();
      assert.equal(await fiveMonths.getAttribute("aria-pressed"),"true");
      await thisMonth.press("Enter");
      assert.equal(await thisMonth.getAttribute("aria-pressed"),"true");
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
          assert.equal(await dive.getByText("48 days with a saved step · 12 rest",{exact:true}).count(),2);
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
      if(mode==="sparse"){
        await weeks.press("Enter");
        await deepDive.getByRole("heading",{name:"Compare weeks",exact:true}).waitFor();
        assert.equal(await weeks.getAttribute("aria-pressed"),"true");
        await deepDive.getByText(/Nothing to compare yet/).waitFor();
        await act("Back to What helped?").press("Enter");
      }else await act("Open What helped?").press("Enter");
      if(mode==="sparse"){
        await page.getByRole("heading",{name:"Nothing to compare yet"}).waitFor();
        assert.equal(await act("Review a weekly cue").count(),0);
        await act("See my activity history").press("Enter");
        const historyTitle=page.getByRole("heading",{name:"Activity history",level:1,exact:true});
        await historyTitle.waitFor();
        await historyTitle.evaluate(heading=>new Promise((resolve,reject)=>requestAnimationFrame(()=>heading===document.activeElement?resolve():reject(new Error("Activity history heading must take focus")))));
      }else{
        await page.getByRole("heading",{name:read.task+" showed up often",exact:true}).waitFor();
        await act("Review a weekly cue").press("Enter");
        await page.getByRole("region",{name:"PlushLife Plus insights"}).getByText(saved,{exact:true}).waitFor();
        const current=page.getByRole("textbox",{name:"Suggested wording"});
        assert.match(await current.inputValue(),/Read a few pages/);
        assert.ok(await current.evaluate(el=>el.readOnly));
        await act("Edit my intention").press("Enter");
        const dialog=p.getByRole("dialog",{name:"My weekly intention"});
        await dialog.waitFor();
        assert.equal(await dialog.getByRole("textbox",{name:"Weekly intention"}).inputValue(),saved,"handoff keeps existing wording byte for byte");
        await dialog.getByRole("button",{name:"Cancel",exact:true}).press("Enter");
        await dialog.waitFor({state:"hidden"});
        await act("Back to What helped?").press("Enter");
        await act("Compare weeks").press("Enter");
        for(const count of [2,4,8])await act(count+" weeks").press("Enter");
        await page.getByText("Not available. Saved checkmarks don’t distinguish versions.",{exact:false}).waitFor();
        assert.equal(await weeks.getAttribute("aria-pressed"),"true");
        await months.click();
        await deepDive.getByRole("heading",{name:"Month to month"}).waitFor();
        assert.equal(await months.getAttribute("aria-pressed"),"true");
      }
      }
      assert.deepEqual(analytics.sort(),["daily_progress","rest_days"],"one bounded read pair for the active trend tool");
    }
    if(output)await p.screenshot({path:output+"/plus-"+mode+".png",fullPage:true});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),cardWidth);
    assert.ok(!writes.some(path=>/verify-play-subscription|weekly_intentions|daily_progress|tracker_tasks|rest_days/.test(path)),writes.join(", "));
    assert.deepEqual(errors,[]);
    console.log(mode+": verified access/deliberate bounded reads, free history, no billing or plan write.");
  }finally{await context.close();}
}
try{
  for(const mode of ["normal","unsubscribed","member","sparse","dive-full","dive-limited","story","context"])await scenario(mode);
}finally{await browser.close();orig.close();}
