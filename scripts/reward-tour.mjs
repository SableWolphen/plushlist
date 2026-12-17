// Local signed-in fixtures only. Run after web:sync with the screen-tour Playwright install.
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
import { companionAccountKey } from "../src/companion-account-storage.mjs";

export async function rewardTour(browser,base,out) {
  const key=companionAccountKey("room:v1",USER_ID);
  for(const mode of ["returning","new","revoked","blocked"]){
    const dark=mode==="returning" || mode==="blocked";
    const width=dark?320:390;
    const context=await browser.newContext({viewport:{width,height:800},isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
    const data=fixtures({dark_mode:dark,reduced_motion:true,appearance_theme:dark?"ocean":null});
    const prior={owned:["bear","cloth-0-0"],layout:{A:{"Right shelf":"bear"}},spent:80,days:{},custom:{keep:true}};
    const guardianWrites=[];
    const errors=[];
    if(mode==="new"){
      data.daily_progress=[];
      data.daily_check_ins=[];
    }
    if(mode==="returning" || mode==="revoked") {
      data.caregiver_links=[{id:"link",owner_user_id:USER_ID,caregiver_email:"friend@example.invalid",label:"Friend",active:mode==="returning",accepted_at:"2026-07-01",can_add_rewards:true}];
      data.support_rewards=[{id:"treat",title:"Picnic",active:true,target_percent:1,approval_required:false},
        {id:"wait",title:"Movie night",active:true,target_percent:1,approval_required:true}];
    }
    await returningSession(context);
    if(mode==="returning" || mode==="blocked") await context.addInitScript(([key,value])=>{
      if(localStorage.getItem(key)===null)localStorage.setItem(key,value);
    },[key,mode==="blocked"?"{":JSON.stringify(prior)]);
    await context.route("**/*",route=>{
      const req=route.request();
      const url=new URL(req.url());
      if(req.url().startsWith(base))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(["POST","PATCH","PUT","DELETE"].includes(req.method()) && url.pathname.endsWith("/support_rewards"))guardianWrites.push(req.postDataJSON());
      return answerSupabase(route,data);
    });
    await keepRealtimeLocal(context);
    const tab=await context.newPage();
    tab.setDefaultTimeout(10000);
    tab.on("pageerror",e=>errors.push(e.message));
    const btn=name=>tab.getByRole("button",{name,exact:typeof name==="string"});
    const click=name=>btn(name).click();
    const saved=()=>tab.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    const shot=async name=>{
      assert.ok(await tab.evaluate(()=>document.scrollingElement.scrollWidth-document.documentElement.clientWidth<=1),name+" horizontal scroll");
      assert.deepEqual(errors,[]);
      await tab.screenshot({path:path.join(out,"rewards-"+mode+"-"+name+".png")});
    };
    const hub=async()=>{
      await tab.locator("button.tr-link").click();
      await tab.getByRole("heading",{name:"My rewards",exact:true}).waitFor();
    };
    try {
      await tab.goto(base+"?view=today");
      await tab.locator("button.tr-link").waitFor();
      await shot("today");
      if(mode==="new"){
        await hub();
        await btn("Check in for 25+ stitches").waitFor();
        assert.equal(await btn(/Guardian gifts/).count(),0);
        await shot("empty");
        await click("Back to Today");
        await click("Done: Drink a glass of water");
        await tab.locator("button.tr-link").filter({hasText:"+30 from today"}).waitFor();
        await shot("earned");
        await hub();
        await tab.locator(".rh-breakdown > summary").click();
        const breakdown=await tab.locator(".rh-breakdown").innerText();
        assert.match(breakdown,/First activity\s*\+20/);
        assert.match(breakdown,/Completed steps\s*\+10/);
        await shot("receipt");
        await click("Open shop");
        await tab.getByRole("region",{name:"Mallow",exact:true}).getByRole("button",{name:"Save as goal"}).click();
        assert.equal((await saved()).goal,"rabbit");
        assert.equal((await saved()).spent??0,0);
        await shot("goal");
        await click("Review · 25 stitches");
        const before=await saved();
        await tab.evaluate(key=>{
          const write=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){if(k===key)throw new Error("Storage full");return write.call(this,k,v);};
        },key);
        await click("Spend 25 stitches");
        await tab.getByText(/Changes cannot be saved/).waitFor();
        assert.deepEqual(await saved(),before);
        assert.equal(await tab.getByText(/Fern is yours/).count(),0);
        await shot("full");
      } else if(mode==="blocked"){
        await hub();
        await tab.getByText("Balance unavailable",{exact:true}).waitFor();
        await click("Open shop");
        assert.equal(await btn(/Review ·/).count(),0);
        assert.equal(await tab.evaluate(key=>localStorage.getItem(key),key),"{");
        await shot("unreadable");
      } else if(mode==="revoked"){
        await hub();
        assert.equal(await btn(/Guardian gifts/).count(),0);
        assert.deepEqual(guardianWrites,[]);
      } else {
        await click("Done: Brush my teeth");
        await tab.locator("button.tr-link").filter({hasText:/from today/}).waitFor();
        await hub();
        await btn(/Guardian gifts/).waitFor();
        assert.equal(await tab.getByText("Picnic",{exact:true}).count(),0);
        const initialBalance=parseInt(await tab.locator(".rh-top strong").textContent());
        await shot("hub");
        await click(/Memory Quilt/);
        await click("Moon");
        await btn("Fold this blanket").waitFor();
        assert.equal((await saved()).spent,80);
        await click("‹ My rewards");
        await click("Open shop");
        await click("Review · 25 stitches");
        assert.equal((await saved()).spent,80);
        await shot("review");
        await click("Cancel");
        assert.equal((await saved()).spent,80);
        await click("Review · 25 stitches");
        await click("Spend 25 stitches");
        const fern=tab.getByRole("region",{name:"Fern",exact:true});
        await fern.getByRole("button",{name:"Place in room"}).click();
        await tab.getByRole("combobox",{name:/Fern/}).selectOption("Left shelf");
        await tab.getByTitle("Fern").waitFor();
        await tab.reload();
        await hub();
        assert.equal(parseInt(await tab.locator(".rh-top strong").textContent()),initialBalance-25);
        const result=await saved();
        assert.equal(result.spent,105);
        assert.deepEqual(result.owned,["bear","cloth-0-0","plant"]);
        assert.deepEqual(result.custom,prior.custom);
        assert.deepEqual(result.layout.A,{"Right shelf":"bear","Left shelf":"plant"});
        assert.equal(result.patches[0],0);
        await click(/^Badges/);
        await tab.getByRole("tab",{name:"Badges",selected:true}).waitFor();
        await shot("collection");
        await click("‹ My rewards");
        await click(/Guardian gifts/);
        await tab.getByText("Picnic",{exact:true}).waitFor();
        await tab.getByText("Locked & pending rewards",{exact:true}).click();
        await tab.getByText(/Goal reached · waiting for guardian approval/).waitFor();
        assert.equal(await btn(/Use reward/).count(),1);
        assert.deepEqual(guardianWrites,[]);
        await click(/Use reward/);
        await tab.getByText("Picnic",{exact:true}).waitFor({state:"detached"});
        assert.equal(guardianWrites.length,1);
        assert.equal(guardianWrites[0].active,false);
        assert.equal((await saved()).spent,105);
        await tab.locator('.pl-app-bottom-nav').getByRole("button",{name:/Progress/}).click();
        await click("My Plush & Rewards");
        await tab.getByRole("heading",{name:"My rewards",exact:true}).waitFor();
        assert.equal(await tab.getByRole("heading",{name:"My progress",exact:true}).count(),0);
      }
      assert.deepEqual(errors,[]);
      console.log("Rewards passed:",mode);
    }catch(e){
      console.error(mode,(await tab.locator("body").innerText()).slice(0,1400),errors);
      throw e;
    }finally{await context.close();}
  }
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const out=path.resolve(process.argv[3]||"reward-tour");
  fs.mkdirSync(out,{recursive:true});
  const server=await serveWww();
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{await rewardTour(browser,"http://127.0.0.1:"+server.address().port+"/",out);}
  finally{await browser.close();server.close();}
}
