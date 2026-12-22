// Built-shop entry point, with isolated fixture accounts and no live purchases.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
import {seedDailyReflectionSeen} from "./daily-reflection-fixture.mjs";
import {answerSupabase,fixtures,keepRealtimeLocal,returningSession,serveWww,SUPABASE_HOST,USER_ID} from "./screen-tour.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";

const server=await serveWww(),base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const screenshots=process.argv[3];
if(screenshots)await fs.mkdir(screenshots,{recursive:true});
const key=companionAccountKey("room:v1",USER_ID);
const initial={days:{},owned:["pjs","decor-button-rug"],roomStyle:"bare",wear:"pjs",spent:0,layout:{A:{"Right floor":"decor-button-rug"}}};
const button=(e,name)=>e.getByRole("button",{name,exact:true});
try{
  for(const width of [320,390,1250]){
    const context=await browser.newContext({viewport:{width,height:844},isMobile:width<=390,hasTouch:width<=390,serviceWorkers:"block",timezoneId:"UTC"});
    const data=fixtures({timezone:"UTC",dark_mode:width===320,reduced_motion:true});
    await seedDailyReflectionSeen(context,{owners:[USER_ID],timezone:"UTC"});
    await returningSession(context);await keepRealtimeLocal(context);
    await context.addInitScript(({key,initial})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(initial));},{key,initial});
    await context.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.request().url().startsWith("https://"+SUPABASE_HOST+"/")?answerSupabase(r,data):r.abort());
    const p=await context.newPage();
    p.setDefaultTimeout(11000);
    await p.goto(base+"?view=today");
    await button(p,"Open My Plush").click();
    await button(p.getByRole("region",{name:"In this space"}),"Stitch Shop").click();
    await p.getByRole("heading",{name:"Stitch Shop",exact:true}).waitFor();
    const saved=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    const before=await saved(),stage=p.locator(".ss-stage"),art=p.locator(".ss-stage-art");
    const shop=p.locator(".ss-shop");
    assert.equal(await shop.locator(".ss-products").count(),0,"default catalog opens artwork instead of hidden-on-page thumbnails");
    assert.ok((await art.boundingBox()).height>=238);
    await button(p,"For the room").click();
    await stage.getByText("Peach Cushion",{exact:true}).waitFor();
    if(width===390){
      const r=await art.boundingBox(),x=Math.floor(r.x+r.width*.79),y=Math.floor(r.y+r.height*.57);
      const cdp=await context.newCDPSession(p);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(const delta of [25,55,84])await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-delta,y}]});
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await cdp.detach();
    }else if(width===320)await button(stage,"Next item").click();
    else await stage.press("ArrowRight");
    await stage.getByText("Honey Floor Lamp",{exact:true}).waitFor();
    assert.equal(await stage.getByText("175 Stitches",{exact:true}).count(),1,"exact cost is not repeated across cards");
    const lamp=art.locator('[data-shop-featured="true"]'),rug=art.locator('[title="Button Rug"]'),plush=art.locator(".tr-pat");
    await lamp.locator("svg").waitFor();
    const [artRect,lampRect,plushRect]=await Promise.all([art.boundingBox(),lamp.boundingBox(),plush.boundingBox()]);
    assert.ok(lampRect.width>=artRect.width*.31||lampRect.width>=140,"selected room item is larger than a thumbnail");
    assert.ok(lampRect.y+lampRect.height>artRect.y+artRect.height*.82,"lamp is on the floor, not floating in the middle");
    assert.ok(Math.abs(lampRect.x+lampRect.width/2-plushRect.x-plushRect.width/2)>=artRect.width*.27,"Plush sits opposite the selected floor item");
    assert.equal(await rug.count(),1,"owned pieces stay visible without being replaced when the other slot is open");
    const buy=button(stage,"Buy for 175 Stitches"),browse=button(stage,"Browse all");
    for(const control of [buy,browse,button(stage,"Previous item"),button(stage,"Next item")]){
      const r=await control.boundingBox();
      assert.ok(r&&r.width>=44&&r.height>=44,"visible 44px preview/action target");
    }
    if(width===390){
      const nav=await p.locator(".pl-app-bottom-nav").boundingBox();
      for(const control of [buy,browse]){
        const r=await control.boundingBox();
        assert.ok(nav&&r.y+r.height<=nav.y,"the whole purchase and Browse row fits above the phone navigation");
      }
    }
    if(screenshots)await p.screenshot({path:screenshots+"/Stitch-Shop-Lamp-"+width+".png"});
    assert.deepEqual(await saved(),before,"swiping to a room item neither saves the preview nor spends");
    await buy.click();
    await button(stage,"Spend 175 stitches").waitFor();
    assert.deepEqual(await saved(),before,"Buy opens confirmation without spending");
    await button(stage,"Cancel").click();
    assert.deepEqual(await saved(),before,"cancel leaves the item and wallet unchanged");
    await browse.click();
    await shop.getByRole("heading",{name:"Browse items"}).waitFor();
    assert.equal(await browse.count(),0,"one catalog toggle, not a second store");
    await button(shop,"Preview Honey Floor Lamp").click();
    await stage.getByText("Honey Floor Lamp",{exact:true}).waitFor();
    await button(stage,"Hide item grid").click();
    assert.equal(await shop.locator(".ss-products").count(),0);
    await button(shop,"For Plush").click();
    await button(stage,"Browse all").click();
    await button(shop,"Preview Buttercup Clip").click();
    await stage.getByText("Buttercup Clip",{exact:true}).waitFor();
    await button(stage,"Hide item grid").click();
    await shop.locator(".ss-top").scrollIntoViewIfNeeded();
    await art.locator('use[href$="#wardrobe-clip-front"]').waitFor({state:"attached"});
    if(screenshots)await p.screenshot({path:screenshots+"/Stitch-Shop-Try-On-"+width+".png"});
    assert.deepEqual(await saved(),before,"trying on a wearable does not change what the Plush is wearing");
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),"no horizontal overflow");
    await context.close();
    console.log(width+"px: real My Plush entry, single large preview, fitted wearable and anchored lamp, browse toggle, exact Buy/confirmation, no writes.");
  }
}finally{await browser.close();server.closeAllConnections();server.close();}
