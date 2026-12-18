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
  const errors=[],writes=[],analytics=[];
  const actor=session();
  const data=fixtures({dark_mode:mode==="sparse"});
  const originalToday=data.daily_progress.at(-1);
  const today=originalToday.progress_date;
  const week=habitWeekDates(today)[0];
  if(mode!=="normal")actor.user.email=syntheticEmail;
  const parts=actor.access_token.split(".");
  parts[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(parts[1],"base64url")),email:actor.user.email})).toString("base64url");
  actor.access_token=parts.join(".");
  const range=completedWeekRange(today,2), read=data.tracker_tasks.find(task=>task.task_key==="tour-read");
  assert.ok(read);
  data.daily_progress=range.blocks.flatMap(block=>Array.from({length:mode==="sparse"?1:4},(_,i)=>({
    user_id:USER_ID,progress_date:shift(block.start,i),completed_keys:[read.task_key],updated_at:shift(block.start,i)+"T20:00:00Z"
  })));
  data.daily_progress.push(originalToday);
  const saved="Keep evenings easy.";
  data.weekly_intentions=[{user_id:USER_ID,week_start:week,body:saved}];
  data.rest_days=range.blocks.map(block=>({user_id:USER_ID,rest_date:shift(block.start,6)}));
  const hasMember=mode==="member"||mode==="sparse";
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
    if(request.method()==="GET"&&url.searchParams.get("limit")==="57"){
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
      const sample=page.getByRole("region",{name:"Deeper patterns"});
      await sample.getByText(/made-up data/i).waitFor();
      assert.equal(await act("Open What helped?").count(),0);
      await act("See a Plus example").press("Enter");
      await act("See Plus").press("Enter");
      await page.getByRole("heading",{name:"Compare Free & Plus"}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Buy|Subscribe/}).count(),0);
      await act("Keep using Free").press("Enter");
      assert.equal(analytics.length,0);
    }else{
      await act("Open What helped?").waitFor();
      assert.equal(analytics.length,0,"member opt-in comes before extra private reads");
      assert.equal(await act("See a Plus example").count(),0);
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
  for(const mode of ["normal","unsubscribed","member","sparse"])await scenario(mode);
}finally{await browser.close();orig.close();}
