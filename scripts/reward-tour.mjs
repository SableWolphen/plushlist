// Local signed-in fixtures only. Run after web:sync with the screen-tour Playwright install.
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
import { quiltKeepsakes } from "../src/plushworld.mjs";
import { companionAccountKey } from "../src/companion-account-storage.mjs";

export async function rewardTour(browser,base,out) {
  const key=companionAccountKey("room:v1",USER_ID);
  for(const mode of ["returning","new","checkin","partial","legacy-mobile","legacy-desktop","revoked","blocked"]){
    const legacy=mode.startsWith("legacy-");
    const desktop=mode==="legacy-desktop";
    const dark=["returning","blocked","legacy-mobile"].includes(mode);
    const width=desktop?1380:dark?320:390;
    const context=await browser.newContext({viewport:{width,height:800},isMobile:!desktop,hasTouch:!desktop,serviceWorkers:"block",reducedMotion:"reduce"});
    const data=fixtures({dark_mode:dark,reduced_motion:true,appearance_theme:dark?"ocean":null});
    const legacyDays=Object.fromEntries([1,3,7,10,19,22,24,28].map(day=>["2025-11-"+String(day).padStart(2,"0"),{hello:1}]));
    const prior={owned:["bear","cloth-0-0","pjs"],layout:{A:{"Right shelf":"bear"}},spent:80,days:legacyDays,patches:{0:0,99:1},blanket:99,storyVoice:"Quiet",favorite:"A bedtime story",custom:{keep:true}};
    const partial={owned:[],layout:{},days:{"2025-11-02":{hello:1},"2025-11-12":{calm:1},"2025-11-30":{rest:1}}};
    const older=Object.fromEntries(Array.from({length:68},(_,i)=>[new Date(Date.UTC(2025,8,i+1)).toISOString().slice(0,10),{hello:1}]));
    const legacyRecord={...prior,days:older,patches:{},blanket:null,roomPacks:{A:"stars",B:"beach"},
      layout:{A:{"Right shelf":"bear"},B:{"Left floor":"lamp"},C:{"Left shelf":"plant"}},owned:["bear","plant","lamp"],
      design:{A:{rug:"Meadow"},B:{floor:"Walnut"}},charms:["🌱"],wear:""};
    assert.deepEqual(quiltKeepsakes(Object.keys(older),legacyRecord),{eligible:11,patches:[],partial:2});
    const guardianWrites=[];
    const errors=[];
    if(legacy||["new","checkin","partial"].includes(mode)){
      data.daily_progress=[];
      data.daily_check_ins=[];
    }
    if(mode==="returning" || mode==="revoked") {
      data.caregiver_links=[{id:"link",owner_user_id:USER_ID,caregiver_email:"friend@example.invalid",label:"Friend",active:mode==="returning",accepted_at:"2026-07-01",can_add_rewards:true}];
      data.support_rewards=[{id:"treat",title:"Picnic",active:true,target_percent:1,approval_required:false},
        {id:"wait",title:"Movie night",active:true,target_percent:1,approval_required:true}];
    }
    await returningSession(context);
    if(legacy||["returning","partial","blocked"].includes(mode)) await context.addInitScript(([key,value])=>{
      if(localStorage.getItem(key)===null)localStorage.setItem(key,value);
    },[key,mode==="blocked"?"{":JSON.stringify(legacy?legacyRecord:mode==="partial"?partial:prior)]);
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
      await tab.getByRole("heading",{name:"Rewards",exact:true}).waitFor();
    };
    const doors=tab.getByRole("navigation",{name:"My Plush and Rewards"});
    const myPlush=()=>doors.getByRole("button",{name:"My Plush",exact:true}).click();
    const rewards=()=>doors.getByRole("button",{name:"Rewards",exact:true}).click();
    const room=tab.getByRole("region",{name:"My Plush and Rewards"});
    const noLegacy=async()=>{assert.equal(await room.getByText(/Saved blankets & patches|Ready to save|saved patches from earlier days|Room packs|Bedtime story/i).count(),0);};
    const rewardOnly=async()=>{
      await room.getByRole("heading",{name:"Rewards",exact:true}).waitFor();
      assert.equal(await room.getByText(/Decorate my room|Personalize my plush|Weekly adventures|My little friends|Comfort me/).count(),0);
      assert.equal(await room.locator(".tr-scene").count(),0);
    };
    try {
      await tab.goto(base+"?view=today");
      await tab.locator("button.tr-link").waitFor();
      await shot("today");
      if(mode==="new"){
        await hub();
        await btn("Check in · +25 stitches").waitFor();
        await room.getByRole("button",{name:/^Memories/}).click();
        await room.getByRole("heading",{name:"Memories",exact:true}).waitFor();
        await noLegacy();
        assert.equal(await btn("Unwrap charm").count(),0);
        await click("‹ Rewards");
        await rewardOnly();
        await click("Stitch Shop");
        await click("‹ Rewards");
        await rewardOnly();
        assert.equal(await btn("Outfit progress").count(),0);
        await myPlush();
        const shopEntry=btn("Stitch Shop");
        assert.equal(await shopEntry.count(),1);
        await tab.getByText("Daisy Snap · 25 Stitches",{exact:true}).waitFor();
        await tab.getByText("25 more Stitches to go. You can still try it on.",{exact:true}).waitFor();
        const beforePreview=await saved();
        await shopEntry.click();
        await click("Browse all");
        await btn("Preview Daisy Snap").waitFor();
        assert.equal(await btn("Preview Daisy Snap").getAttribute("aria-pressed"),"true");
        assert.equal(await tab.locator(".ss-products button").first().getAttribute("aria-label"),"Preview Daisy Snap");
        await tab.locator(".ss-stage").getByText("Daisy Snap",{exact:true}).waitFor();
        await shot("starter-preview");
        await btn("Save as goal").waitFor();
        assert.equal(await btn("Buy for 25 Stitches").count(),0);
        await click("Expand preview");
        await tab.getByRole("dialog",{name:"Expanded shop preview"}).waitFor();
        await click("Close preview");
        await click("‹ My Plush");
        assert.deepEqual(await saved(),beforePreview);
        await rewards();
        await click("Unwrap charm");
        await tab.getByText(/Today’s charm is already yours/).waitFor();
        assert.equal((await saved()).charms.length,1);
        assert.equal((await saved()).spent??0,0);
        await rewards();
        assert.equal(await btn(/Guardian gifts/).count(),0);
        await shot("empty");
        await tab.locator('.pl-app-bottom-nav').getByRole("button",{name:/Today/}).click();
        await click("Done: Drink a glass of water");
        await tab.locator("button.tr-link").filter({hasText:"+30 from today"}).waitFor();
        await shot("earned");
        await hub();
        await tab.locator(".rh-breakdown > summary").click();
        const breakdown=await tab.locator(".rh-breakdown").innerText();
        assert.match(breakdown,/First activity\s*\+20/);
        assert.match(breakdown,/Completed steps\s*\+10/);
        await shot("receipt");
        await myPlush();
        await tab.getByText("You have enough to get it. Try it on first.",{exact:true}).waitFor();
        await click("Stitch Shop");
        await click("Browse all");
        await btn("Preview Daisy Snap").waitFor();
        assert.equal(await btn("Preview Daisy Snap").getAttribute("aria-pressed"),"true");
        await click("Buy for 25 Stitches");
        await click("Cancel");
        assert.equal((await saved()).spent??0,0);
        assert.equal((await saved()).owned.includes("wardrobe-stitch-daisy-snap"),false);
        await click("For the room");
        await click("Friends");
        if(!await btn("Preview Mallow").isVisible())await click("Show more items");
        await click("Preview Mallow");
        await click("Save as goal");
        assert.equal((await saved()).goal,"rabbit");
        assert.equal((await saved()).spent??0,0);
        await shot("goal");
        if(!await btn("Preview Fern").isVisible())await click("All");
        await click("Preview Fern");
        await click("Buy for 25 Stitches");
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
      } else if(mode==="checkin"){
        await hub();
        await click("Check in · +25 stitches");
        const popup=tab.getByRole("region",{name:"How are you today?"});
        await popup.getByRole("button",{name:/Happy/}).click();
        if(await popup.isVisible())await popup.getByRole("button",{name:"Close",exact:true}).click();
        await hub();
        await tab.locator(".rh-breakdown > summary").filter({hasText:"+25 from today"}).click();
        const first=await tab.locator(".rh-breakdown").innerText();
        assert.match(first,/First activity\s*\+20/);
        assert.match(first,/Check-in\s*\+5/);
        assert.equal(await btn("Check in · +5 stitches").count(),0);
        const after=await saved();
        await tab.reload();
        await hub();
        await tab.locator(".rh-breakdown > summary").filter({hasText:"+25 from today"}).waitFor();
        assert.deepEqual((await saved()).days,after.days);
        await shot("checkin");
      } else if(mode==="partial"){
        await tab.getByRole("button",{name:"Open My Plush",exact:true}).click();
        await tab.getByRole("heading",{name:"My Plush",exact:true}).waitFor();
        await room.getByRole("button",{name:/^Memories/}).click();
        await room.getByRole("heading",{name:"Memories"}).waitFor();
        await noLegacy();
        assert.deepEqual((await saved()).days,partial.days);
        await shot("partial");
      } else if(legacy){
        await tab.getByRole("button",{name:"Open My Plush",exact:true}).click();
        await room.getByRole("heading",{name:"My Plush",exact:true}).waitFor();
        await noLegacy();
        await shot("toybox-room");
        await room.getByRole("button",{name:/^Memories/}).click();
        await room.getByRole("heading",{name:"Memories"}).waitFor();
        await noLegacy();
        assert.equal(await btn("Unwrap charm").count(),0);
        await shot("toybox-collection");
        await myPlush();
        await click(/^Decorate$/);
        await room.getByRole("heading",{name:"Decorate my room"}).waitFor();
        assert.equal(await tab.locator('.tr-bedroom image[href$="/galaxy.svg"]').count(),1);
        await noLegacy();
        await shot("toybox-editor");
        await rewards();
        await rewardOnly();
        await noLegacy();
        await shot("toybox-rewards");
        const retained=await saved();
        for(const prop of ["days","patches","blanket","roomPacks","layout","design","owned","charms","spent"])
          assert.deepEqual(retained[prop],legacyRecord[prop],prop+" must not change just by visiting");
      } else if(mode==="blocked"){
        await hub();
        await tab.getByText("Balance unavailable",{exact:true}).waitFor();
        await myPlush();
        await click("Stitch Shop");
        await click("Browse all");
        await click("For the room");
        assert.equal(await btn(/Buy for|Spend \d+ stitches/).count(),0);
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
        assert.equal(await btn(/Memory Quilt/).count(),0);
        await myPlush();
        assert.equal(await tab.getByText("Bedtime story",{exact:true}).count(),0);
        await click("Dress up");
        await tab.getByRole("region",{name:"Room outfits"}).getByRole("button",{name:"Berry pajamas"}).click();
        assert.notEqual((await saved()).wear,"pjs","trying on an owned item has no persistence");
        await click("Save outfit");
        await tab.getByText("Outfit saved. No Stitches spent.",{exact:true}).waitFor();
        assert.equal((await saved()).wear,"pjs");
        assert.equal((await saved()).spent,80);
        await myPlush();
        await room.getByRole("button",{name:/^Memories/}).click();
        await room.getByRole("heading",{name:"Memories"}).waitFor();
        await noLegacy();
        await myPlush();
        await click("Dress up");
        const blanket=tab.getByRole("combobox",{name:"Bedtime blanket"});
        assert.equal(await blanket.inputValue(),"99");
        await blanket.selectOption("0");
        await tab.getByText("Your plush will use this blanket when tucked in.",{exact:true}).waitFor();
        assert.equal((await saved()).blanket,0);
        assert.equal((await saved()).spent,80);
        await shot("keepsake");
        await myPlush();
        await click("Spend time together");
        await click("Tuck in");
        await tab.locator('.tr-scene [role="img"][aria-label^="Moonlight"]').waitFor();
        await rewards();
        await rewardOnly();
        await myPlush();
        await click("Stitch Shop");
        await click("Browse all");
        await click("For the room");
        if(!await btn("Preview Fern").isVisible())await click("All");
        await click("Preview Fern");
        await click("Buy for 25 Stitches");
        assert.equal((await saved()).spent,80);
        await shot("review");
        await click("Cancel");
        assert.equal((await saved()).spent,80);
        if(!await btn("Preview Fern").isVisible())await click("All");
        await click("Preview Fern");
        await click("Buy for 25 Stitches");
        await click("Spend 25 stitches");
        await click("Preview placement in My Plush");
        await tab.getByRole("heading",{name:"Decorate my room",exact:true}).waitFor();
        assert.equal(await tab.getByRole("combobox",{name:"Owned decoration"}).inputValue(),"plant");
        await tab.getByRole("combobox",{name:"Preview placement"}).selectOption("Left shelf");
        assert.equal((await saved()).layout.A["Left shelf"],undefined);
        await click("Save layout");
        await tab.getByTitle("Fern").waitFor();
        await tab.reload();
        await hub();
        assert.equal(parseInt(await tab.locator(".rh-top strong").textContent()),initialBalance-25);
        const result=await saved();
        assert.equal(result.spent,105);
        assert.deepEqual(result.owned,["bear","cloth-0-0","pjs","plant"]);
        assert.deepEqual(result.custom,prior.custom);
        assert.deepEqual(result.layout.A,{"Right shelf":"bear","Left shelf":"plant"});
        assert.deepEqual(result.patches,{0:0,99:1});
        assert.equal(result.blanket,0);
        assert.equal(result.wear,"pjs");
        assert.equal(result.storyVoice,prior.storyVoice);
        assert.equal(result.favorite,prior.favorite);
        await myPlush();
        await click("Dress up");
        assert.equal(await tab.getByRole("combobox",{name:"Bedtime blanket"}).inputValue(),"0");
        await myPlush();
        await room.getByRole("button",{name:/^Memories/}).click();
        await click(/^All badges/);
        await tab.getByRole("heading",{name:"Badges",exact:true}).waitFor();
        await shot("collection");
        await rewards();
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
        assert.equal(await btn("My Plush & Rewards").count(),0,"Progress has no duplicate Rewards destination");
        await tab.locator('.pl-app-bottom-nav').getByRole("button",{name:/Today/}).click();
        await hub();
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
