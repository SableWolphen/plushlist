import {seedDailyReflectionSeen} from "./daily-reflection-fixture.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import {fixtures,keepRealtimeLocal,serveWww,session,answerSupabase,STORAGE_KEY,SUPABASE_HOST,USER_ID,verifyTabBar} from "./screen-tour.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";
import {RAINY_DAY_PREVIEW} from "../src/rainy-day-preview.mjs";

const roomKey=companionAccountKey("room:v1",USER_ID);
const prior={days:{},spent:95,owned:["wall-rose-check","chair","decor-little-lamp","wardrobe-beanie","wardrobe-scarf","wall-petal-rain"],wear:"wardrobe-scarf",wearExtra:"wardrobe-beanie",
  layout:{A:{"Right floor":"decor-little-lamp","Left floor":"chair"},B:{}},design:{A:{wall:"wall-rose-check"},B:{wall:"wall-petal-rain"}},slot:"A"};
const openDate="2027-04-14T17:00:00Z",mayEnd="2027-06-01T04:59:59Z",summer="2027-06-01T05:00:00Z";
const server=await serveWww(),base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const out=process.argv[3];
if(out)await fs.mkdir(out,{recursive:true});
const button=(page,name)=>page.getByRole("button",{name,exact:true});
const hub=p=>p.getByRole("region",{name:"My Plush and Rewards",exact:true});
const chooser="Preview the Rainy Day collection";
const tryBoth="Preview both, save neither Try the coat on your Plush and the wallpaper on your room walls.";
const stop="Stop trying the set Your original room and outfit stay just as they were.";
const screenshot=async(p,name)=>{if(out)await p.screenshot({path:path.join(out,name+".png"),animations:"disabled"});};
const roomRecord=p=>p.evaluate(key=>localStorage.getItem(key),roomKey);
const painted=(p,scope=".rainy-day")=>p.locator(scope).locator(`use[href$="#${RAINY_DAY_PREVIEW.coat}-front"]`);
const wallpaper=(p,scope=".rainy-day")=>p.locator(scope).locator('pattern path[fill="#52787a"]');
const reach=async p=>{
  await button(p,"Open My Plush").click();
  await button(hub(p),"Stitch Shop").click();
  await hub(p).getByRole("heading",{name:"Stitch Shop",exact:true}).waitFor();
};
const stable=async target=>target.waitFor({state:"visible"});
async function open(width,date=openDate){
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,isMobile:width<600,deviceScaleFactor:1,timezoneId:"America/Chicago",reducedMotion:"reduce",serviceWorkers:"block"});
  const data=fixtures({dark_mode:width===320,appearance_theme:width===320?"ocean":null,reduced_motion:true});
  data.daily_progress=[];
  data.daily_check_ins=[];
  await seedDailyReflectionSeen(ctx,{owners:[USER_ID],timezone:data.app_preferences[0].timezone,clock:date});
  const account=session(),expiry=Math.floor(Date.parse("2028-01-01")/1000);
  const bits=account.access_token.split(".");
  bits[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(bits[1],"base64url")),exp:expiry})).toString("base64url");
  account.access_token=bits.join(".");account.expires_at=expiry;
  const stored=width===320?{...prior,roomStyle:"bare"}:prior;
  await ctx.addInitScript(([key,s,room,roomRecord])=>{
    localStorage.setItem(key,JSON.stringify(s));
    if(!localStorage.getItem(room))localStorage.setItem(room,JSON.stringify(roomRecord));
    const now=new Date();
    const monday=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7),12));
    localStorage.setItem("plushlife:weekly-kickoff-done:"+monday.toISOString().slice(0,10),"1");
  },[STORAGE_KEY,account,roomKey,stored]);
  await keepRealtimeLocal(ctx);
  const writes=[],progressBodies=[],errors=[];
  await ctx.route("**/*",route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.url().startsWith(base))return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    if(["POST","PATCH","PUT","DELETE"].includes(req.method())){
      writes.push(url.pathname);
      if(url.pathname==="/rest/v1/daily_progress"&&req.postData()){
        const body=req.postDataJSON();
        progressBodies.push(...(Array.isArray(body)?body:[body]));
      }
    }
    if(url.pathname==="/auth/v1/user")return route.fulfill({json:account.user,headers:{"access-control-allow-origin":"*"}});
    return answerSupabase(route,data);
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(11000);
  p.on("pageerror",error=>errors.push(error.message));
  await p.clock.setFixedTime(new Date(date));
  await p.goto(base+"?view=today",{waitUntil:"networkidle"});
  return {ctx,p,errors,writes,progressBodies};
}
async function showCoatDesign(p){
  const use=painted(p).first();
  await use.waitFor({state:"attached"});
  for(let tries=0;tries<40;tries++){
    if(await use.evaluate(node=>node.getBBox().width>0))return;
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.fail("Cherry Raincoat SVG appeared but did not paint");
}
async function touchTarget(node){
  const box=await node.boundingBox();
  assert.ok(box&&box.height>=44&&box.width>=44,JSON.stringify(box));
}
try{
  {
    const {ctx,p,errors,writes}=await open(390);
    await reach(p);
    const before=await roomRecord(p);
    const beforeWrites=writes.slice();
    await button(hub(p),"Seasonal").click();
    const preview=button(hub(p),chooser);
    assert.ok(await preview.evaluate(el=>!el.closest("details")&&el.getBoundingClientRect().bottom<innerHeight-54),"seasonal collection is visible without a drawer");
    await preview.click();
    await stable(hub(p).getByRole("heading",{name:"Rainy Day collection",exact:true}));
    assert.equal(await roomRecord(p),before,"the visible seasonal path opens a preview without applying either item");
    assert.deepEqual(writes,beforeWrites);
    assert.deepEqual(errors,[]);
    await ctx.close();
  }
  for(const width of [320,390,1240]){
    const {ctx,p,errors,writes,progressBodies}=await open(width);
    if(width<600)await verifyTabBar(p,5);
    await reach(p);
    const before=await roomRecord(p);
    const beforeWrites=writes.slice(),beforeProgress=progressBodies.length;
    await touchTarget(button(hub(p),chooser));
    await button(hub(p),chooser).press("Enter");
    const heading=hub(p).getByRole("heading",{name:"Rainy Day collection",exact:true});
    await stable(heading);
    await showCoatDesign(p);
    await hub(p).getByText("Cherry Raincoat",{exact:true}).waitFor();
    await hub(p).getByText("Raindrop wallpaper",{exact:true}).waitFor();
    assert.equal(await wallpaper(p).count(),1);
    await screenshot(p,`cards-${width}`);
    const tryButton=button(hub(p),tryBoth);
    await touchTarget(tryButton);
    assert.equal(await tryButton.locator("small").evaluate(el=>getComputedStyle(el).color),"rgb(255, 244, 221)");
    await tryButton.press("Enter");
    const stage=hub(p).getByRole("region",{name:"Both items in your room"});
    await stable(stage);
    await showCoatDesign(p);
    assert.equal(await painted(p,'.rainy-live').count(),1);
    assert.equal(await wallpaper(p,'.rainy-live').count(),1);
    assert.equal(await stage.getByTitle("Honey Floor Lamp",{exact:true}).count(),1);
    assert.equal(await stage.getByTitle("Reading chair",{exact:true}).count(),1);
    assert.equal(await button(hub(p),stop).evaluate(node=>document.activeElement===node),true);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await hub(p).getByRole("button",{name:/^(buy|claim|save layout|equip|subscribe)/i}).count(),0);
    assert.equal(await roomRecord(p),before,"preview must not write owner, balance, current outfit, saved room, or goal");
    assert.deepEqual(writes,beforeWrites);
    await screenshot(p,`try-both-${width}`);
    if(width===390){
      await p.clock.setFixedTime(new Date(mayEnd));
      await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
      await stable(stage);
      await p.clock.setFixedTime(new Date(summer));
      await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
      await hub(p).getByRole("heading",{name:"Available to preview in spring",exact:true}).waitFor();
      assert.equal(await hub(p).getByText("Cherry Raincoat",{exact:true}).count(),0);
      assert.equal(await painted(p).count(),0);
      assert.equal(await wallpaper(p).count(),0);
      assert.equal(await roomRecord(p),before);
      // Moving the clock also triggers the app's usual presence and empty
      // daily bootstrap. It is not a preview action and must not complete work.
      assert.ok(writes.slice(beforeWrites.length).every(url=>[
        "/rest/v1/user_presence","/rest/v1/rpc/record_plushlist_visit","/rest/v1/daily_progress","/rest/v1/rpc/guardian_daily_checkin_summary","/rest/v1/rpc/list_my_support_relationships",
      ].includes(url)));
      assert.ok(progressBodies.slice(beforeProgress).every(row=>row.completed_keys?.length===0));
      await screenshot(p,"out-of-season");
    } else {
      await button(hub(p),stop).press("Enter");
      await stable(tryButton);assert.ok(await tryButton.evaluate(node=>document.activeElement===node));
      assert.equal(await stage.count(),0);
    }
    if(width===1240){
      await button(hub(p),"See regular Progress").click();
      await p.getByRole("heading",{name:/my progress/i}).waitFor();
      assert.equal(await painted(p).count(),0);
      await reach(p);
    } else {
      await button(hub(p),"Keep using the regular Stitch Shop").click();
      await hub(p).getByRole("heading",{name:"Stitch Shop",exact:true}).waitFor();
    }
    if(width===390)assert.equal(await button(hub(p),chooser).count(),0);
    await button(hub(p),"Browse all").click();
    await button(hub(p),"Costumes").click();
    const more=button(hub(p),"Show more items");
    while(await more.isVisible())await more.click();
    const puddle=hub(p).getByRole("region",{name:"Puddle Raincoat",exact:true});
    await stable(puddle);
    assert.match(await puddle.innerText(),/120 Stitches/);
    assert.equal(await hub(p).getByRole("button",{name:"Preview Cherry Raincoat",exact:true}).count(),0);
    await button(hub(p),"For the room").click();
    await button(hub(p),"Wallpaper").click();
    while(await more.isVisible())await more.click();
    assert.equal(await hub(p).getByRole("button",{name:"Preview Petal Rain",exact:true}).count(),width===390?0:1);
    assert.equal(await hub(p).getByRole("button",{name:"Preview Raindrop wallpaper",exact:true}).count(),0);
    if(width===390){
      await button(hub(p),"My items").click();
      await button(hub(p),"Preview Petal Rain").waitFor();
      assert.match(await hub(p).getByRole("region",{name:"Petal Rain",exact:true}).innerText(),/Owned/);
    }
    await button(hub(p).getByRole("navigation",{name:"My Plush and Rewards",exact:true}),"My Plush").click();
    await hub(p).getByRole("heading",{name:"My Plush",exact:true}).waitFor();
    assert.equal(await p.locator('.tb-playroom-stage use[href$="#wardrobe-scarf-front"]').count(),1);
    assert.equal(await p.locator('.tb-playroom-stage use[href$="#wardrobe-beanie-front"]').count(),1);
    assert.equal(await painted(p, ".tr-scene").count(),0);
    assert.equal(await wallpaper(p, ".tr-scene").count(),0);
    assert.equal(await roomRecord(p),before);
    if(width!==390)assert.deepEqual(writes,beforeWrites);
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(`${width}px: illustrated fitting, actual room/coat preview, keyboard and zero account writes, original scene restored; standard catalog untouched.`);
  }
  const {p,ctx,errors}=await open(390,"2026-12-18T17:00:00Z");
  await reach(p);
  assert.equal(await button(hub(p),chooser).count(),0,"no off-season collection listing in the regular shop");
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log("Spring-to-summer expiry and out-of-season startup keep the seasonal art out of the regular shop.");
}finally{await browser.close();server.closeAllConnections();server.close();}
