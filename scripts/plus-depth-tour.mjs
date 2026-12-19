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
    await p.goto(base+"?view=care");
    await p.getByRole("button",{name:"Sleep",exact:true}).first().click();
    const mixDoor=p.locator("summary").filter({hasText:"Soundscape mixer"});
    await mixDoor.click();
    const mixer=p.getByRole("region",{name:"Mix soundscapes"});
    if(hasMember){
      await mixer.getByRole("button",{name:"Save mix"}).click();
      await mixer.getByText("Mix saved on this device.").waitFor();
      await mixer.getByRole("slider",{name:"Soft rain volume"}).press("ArrowRight");
      await mixer.getByRole("button",{name:"Load saved mix"}).click();
      assert.equal(await mixer.getByRole("slider",{name:"Soft rain volume"}).inputValue(),"45");
      await mixer.getByRole("button",{name:"Play mix"}).click();
      await mixer.getByRole("button",{name:"Stop mix"}).click();
      await mixer.getByText("Mix stopped.").waitFor();
      assert.ok(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).rain===45,"plush.plus-depth.v1:"+USER_ID+":mix"));
    }else{
      await p.getByText(/You can still play individual sounds/).waitFor();
      assert.equal(await mixer.count(),0);
    }
    await p.getByRole("button",{name:"Plan",exact:true}).first().click();
    await p.getByRole("button",{name:"Templates",exact:true}).click();
    const packsDoor=p.locator("summary").filter({hasText:"Routine packs"});
    await packsDoor.click();
    const packs=p.getByRole("region",{name:"Editable routine packs"});
    if(hasMember){
      await packs.getByRole("button",{name:"Edit pack"}).click();
      await packs.getByRole("textbox",{name:"Pack name"}).fill("My verified test pack");
      await packs.getByRole("textbox",{name:"Step 1 Tiny version (optional)"}).fill("A tiny first test");
      await packs.getByRole("button",{name:"Save pack"}).click();
      await packs.getByText("Pack saved on this device.").waitFor();
      await packs.getByRole("button",{name:"Start checklist"}).click();
      await packs.getByRole("checkbox",{name:"Use Tiny versions"}).check();
      await packs.getByRole("checkbox",{name:"A tiny first test"}).check();
      await packs.getByRole("button",{name:"Close checklist"}).click();
      await packs.getByText("Checklist closed. Your tasks and reminders didn’t change.").waitFor();
      await p.reload();
      await p.getByRole("button",{name:"Plan",exact:true}).first().click();
      await p.getByRole("button",{name:"Templates",exact:true}).click();
      await packsDoor.click();
      await packs.getByText("Tiny version: A tiny first test").waitFor();
    }else{
      await p.getByText(/Create your own tasks and routines anytime/).waitFor();
      assert.equal(await packs.count(),0);
      assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith("plush.plus-depth")).length),0);
    }
    if(output)await p.screenshot({path:output+"/plus-depth-"+mode+".png",fullPage:true});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),cardWidth);
    assert.ok(!writes.some(path=>/verify-play-subscription|weekly_intentions|daily_progress|tracker_tasks|rest_days/.test(path)),writes.join(", "));
    assert.deepEqual(errors,[]);
    console.log(mode+": verified Plus access, mix and pack entrances, no billing or plan write.");
  }finally{await context.close();}
}
try{
  for(const mode of ["normal","unsubscribed","member"])await scenario(mode);
}finally{await browser.close();orig.close();}
