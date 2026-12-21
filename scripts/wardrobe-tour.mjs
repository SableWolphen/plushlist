import {seedDailyReflectionSeen} from "./daily-reflection-fixture.mjs";
// Built product journey with synthetic sessions; production network is blocked.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,serveWww,session,STORAGE_KEY,SUPABASE_HOST,USER_ID} from "./screen-tour.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";
import {availableInShop,seasonalLabel} from "../src/stitch-shop-rules.mjs";
import {SHOP_DETAILS} from "../src/stitch-shop-catalog.mjs";
import {ROOM_WEARABLES,WARDROBE_GROUPS} from "../src/room-wardrobe.mjs";
const A=USER_ID,B="00000000-0000-4000-8000-000000000088",roomKey=id=>companionAccountKey("room:v1",id);
const server=await serveWww(),base=`http://127.0.0.1:${server.address().port}/`;
const b=await chromium.launch({executablePath:process.env.CHROME_BIN});
const output=process.argv[3];
if(output)await fs.mkdir(output,{recursive:true});
const button=(e,name)=>e.getByRole("button",{name,exact:true});
const region=(p,name)=>p.getByRole("region",{name,exact:true});
const nav=p=>p.getByRole("navigation",{name:"My Plush and Rewards"});
const closet=p=>region(p,"Room outfits");
const dialog=(p,name="Expanded shop preview")=>p.getByRole("dialog",{name,exact:true});
const trigger=(p,name="Buttercup Clip")=>button(region(p,name),"Preview "+name);
const record=(p,id=A)=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),roomKey(id));
const svg=(p,id)=>p.locator('use[href="./assets/plush-wardrobe-v1.svg#'+id+'-front"]');
const prior={days:{},owned:["pjs","stars","cloth-0-0","bear"],layout:{A:{"Right shelf":"bear"}},spent:5,wear:"pjs",accessory:"cloth-0-0",custom:{keep:true}};
const poor={days:{},owned:["stars"],layout:{},spent:0,wear:"stars"};
const other={...poor,owned:["mint"],wear:"mint"};
function fake(id){
  const s=session();
  s.user={...s.user,id,email:(id===A?"a":"b")+"-wardrobe@example.invalid"};
  const parts=s.access_token.split(".");
  parts[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(parts[1],"base64url")),sub:id,email:s.user.email})).toString("base64url");
  s.access_token=parts.join(".");
  return s;
}
async function device(width,rich=true,allOwned=false,opt={}){
  const context=await b.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,serviceWorkers:"block",reducedMotion:"reduce",timezoneId:"America/Chicago"});
  const accounts={[A]:fake(A),[B]:fake(B)};
  if(opt.fresh)accounts[A].user.created_at="2026-12-18T13:00:00Z";
  if(opt.time){
    const expires=Math.floor(Date.parse(opt.time)/1000)+86400*365;
    for(const a of Object.values(accounts)){
      const parts=a.access_token.split(".");
      parts[1]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(parts[1],"base64url")),exp:expires})).toString("base64url");
      a.access_token=parts.join(".");a.expires_at=expires;
    }
  }
  const mk=id=>{
    const data=fixtures({dark_mode:width===320,appearance_theme:width===320?"ocean":null,reduced_motion:true});
    for(const [key,rows] of Object.entries(data))data[key]=rows.map(row=>({...row,user_id:id}));
    if(!rich||id===B){data.daily_progress=[];data.daily_check_ins=[];}return data;
  };
  const data={[A]:mk(A),[B]:mk(B)};
  await seedDailyReflectionSeen(context,{owners:[A,B],timezone:data[A].app_preferences[0].timezone,clock:opt.time});
  const records={[A]:rich?(allOwned?{...prior,owned:[...new Set([...prior.owned,...ROOM_WEARABLES.map(x=>x[0])])]}:prior):poor,[B]:other};
  if(opt.fresh)delete records[A];
  if(opt.saved)records[A]=opt.saved;
  await context.addInitScript(({token,accounts,records,keys,owner})=>{
    localStorage.setItem(token,JSON.stringify(accounts[sessionStorage.getItem("wardrobe-fixture-owner")||owner]));
    for(const id in keys)if(records[id]&&!localStorage.getItem(keys[id]))localStorage.setItem(keys[id],JSON.stringify(records[id]));
    const t=new Date(),m=new Date(Date.UTC(t.getFullYear(),t.getMonth(),t.getDate()-((t.getDay()+6)%7),12));
    localStorage.setItem("plushlife:weekly-kickoff-done:"+m.toISOString().slice(0,10),"1");
  },{token:STORAGE_KEY,accounts,records,keys:{[A]:roomKey(A),[B]:roomKey(B)},owner:A});
  await keepRealtimeLocal(context);
  const errors=[],writes=[];
  let access=opt.access??"free";const entitlementReads=[];
  await context.route("**/*",route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.url().startsWith(base))return route.continue();
    if(u.hostname!==SUPABASE_HOST)return route.abort();
    const id=(req.headers().authorization||"").endsWith(accounts[B].access_token)?B:A;
    if(["POST","PATCH","DELETE"].includes(req.method())&&!u.pathname.startsWith("/auth"))writes.push(u.pathname);
    if(u.pathname==="/auth/v1/user"&&req.method()==="GET")return route.fulfill({json:accounts[id].user,headers:{"access-control-allow-origin":"*"}});
    if(opt.access&&u.pathname==="/rest/v1/entitlements"&&req.method()==="GET"){
      assert.equal(u.searchParams.get("user_id"),"eq."+id);
      entitlementReads.push(access);
      const row={user_id:access==="other"?B:id,provider:"google_play",product_id:"plushlife_plus:plus-yearly",status:"active",
        last_verified_at:new Date(Date.now()-1000).toISOString(),expires_at:new Date(Date.now()+(access==="expired"?-1000:600000)).toISOString()};
      return route.fulfill({json:access==="free"?[]:[row],headers:{"access-control-allow-origin":"*","cache-control":"no-store"}});
    }
    return answerSupabase(route,data[id]);
  });
  const newPage=async()=>{const p=await context.newPage();p.setDefaultTimeout(13000);if(opt.time)await p.clock.install({time:new Date(opt.time)});p.on("pageerror",e=>errors.push(e.message));await p.goto(base+"?view=today");await button(p,"Open My Plush").waitFor();return p;};
  return {context,newPage,errors,writes,entitlementReads,access:value=>{access=value}};
}
async function shop(p){await button(p,"Open My Plush").click();await button(p,"Stitch Shop").click();await button(p,"Browse all").click();await trigger(p).waitFor();await p.waitForLoadState("networkidle");}
async function dress(p){await button(nav(p),"My Plush").click();await button(p,"Dress up").click();await closet(p).waitFor();}
async function tap(e){const r=await e.boundingBox();assert.ok(r&&r.width>=44&&r.height>=44,`Target size: ${JSON.stringify(r)}`);}
async function fit(p){assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));}
async function showAll(p){const more=button(p,"Show more items");while(await more.isVisible())await more.click();}
async function tryClip(p,kbd=false){
  await tap(trigger(p));if(kbd)await trigger(p).press("Enter");else await trigger(p).click();
  const stage=p.locator(".ss-stage");
  await svg(stage,"wardrobe-clip").waitFor({state:"attached"});
  assert.equal(await svg(stage,"wardrobe-clip").count(),1);
}
try{
 for(const width of [320,390,1250]){
  const days=Object.fromEntries(Array.from({length:27},(_,i)=>[`2026-01-${String(i+1).padStart(2,"0")}`,{steps:1}]));
  const storyEnv=await device(width,true,false,{saved:{...prior,days}});
  const storyPage=await storyEnv.newPage();
  await button(storyPage,"Open My Plush").click();
  const outfitShelf=region(storyPage,"Your outfits");
  const quickLook=button(outfitShelf,"Try on Mint pajamas");
  await quickLook.waitFor();
  assert.ok(await quickLook.evaluate(el=>{
    const box=el.querySelector(".tb-owned-art").getBoundingClientRect();
    const art=el.querySelector(".lp-character").getBoundingClientRect();
    const label=el.querySelector("strong").getBoundingClientRect();
    return art.bottom<=box.bottom+1&&box.bottom<label.top&&art.width>0;
  }),"owned artwork paints without overlapping its name");
  assert.ok(await quickLook.evaluate(el=>!el.closest("details")),"owned outfit previews remain directly reachable");
  const playroom=region(storyPage,"Playroom");
  for(const name of ["Dress up","Decorate","Lighting"]){
    const action=button(playroom,name);await tap(action);
    assert.ok(await action.evaluate(el=>!el.closest("details")&&el.getBoundingClientRect().bottom<innerHeight-54),"primary room tools fit above navigation");
  }
  for(const name of ["Stitch Shop","Memories"]){
    const action=button(region(storyPage,"In this space"),name);await action.waitFor();
    assert.ok(await action.evaluate(el=>!el.closest("details")),"main destination is not hidden in a disclosure");
  }
  const beforeTry=await record(storyPage);
  await button(playroom,"Say hi to Plush").press("Enter");
  await playroom.getByText("Plush says hi!",{exact:true}).waitFor();
  assert.equal(await playroom.locator(".lp-character").getAttribute("data-still"),"yes","greeting respects reduced motion");
  assert.deepEqual(await record(storyPage),beforeTry,"greeting spends or saves nothing");
  const benefit=storyPage.getByRole("heading",{name:"What Plus adds",exact:true});
  assert.ok(await benefit.evaluate(el=>el.nextElementSibling?.textContent.includes("Deep Dive")&&el.nextElementSibling?.nextElementSibling?.textContent==="Explore Plus"),"benefits appear before plans action");
  await button(storyPage,"Explore Plus").click();
  await dialog(storyPage,"About PlushLife Plus").waitFor();
  await button(storyPage,"Close Plus plans").click();
  assert.deepEqual(await record(storyPage),beforeTry,"viewing Plus does not start a transaction");
  await quickLook.click();
  await closet(storyPage).getByText("Preview only · nothing saved or spent",{exact:true}).waitFor();
  assert.deepEqual(await record(storyPage),beforeTry,"landing try-on never changes ownership, currency or wear without Save outfit");
  await button(storyPage,"‹ My Plush").click();
  if(output)await storyPage.screenshot({path:output+"/room-discovery-"+width+".png",animations:"disabled"});
  await button(region(storyPage,"In this space"),"Stitch Shop").click();
  await storyPage.getByRole("heading",{name:"Stitch Shop",exact:true}).waitFor();
  const swipeStage=storyPage.locator(".ss-stage"),activeName=()=>swipeStage.locator(".ss-stage-note strong").textContent();
  assert.equal(await storyPage.locator(".ss-products").count(),0,"large swipe preview opens before the optional item grid");
  assert.ok((await swipeStage.boundingBox()).height>=240,"shop artwork has room to be seen");
  const firstPreview=await activeName();
  const shopBefore=await record(storyPage);
  if(width===390){
    await swipeStage.scrollIntoViewIfNeeded();
    const r=await swipeStage.boundingBox(),x=Math.floor(r.x+r.width*.78),y=Math.floor(r.y+r.height*.55);
    const cdp=await storyPage.context().newCDPSession(storyPage);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    for(const d of [25,55,90,115])await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-d,y}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    assert.notEqual(await activeName(),firstPreview,"touch swipe advances one try-on");
    await cdp.detach();
  }else{
    await swipeStage.press("ArrowRight");
    assert.notEqual(await activeName(),firstPreview,"keyboard advances one try-on");
  }
  await button(storyPage,"Previous item").click();
  assert.equal(await activeName(),firstPreview);
  assert.deepEqual(await record(storyPage),shopBefore,"swiping does not save an outfit or spend");
  await button(storyPage,"‹ My Plush").click();
  await playroom.waitFor();
  await button(playroom,"Decorate").click();
  const editor=region(storyPage,"Manual room decoration");
  const pick=editor.getByLabel("Owned decoration");
  const note=storyPage.getByRole("note",{name:"Item story"});
  await pick.selectOption("bear");
  await note.getByText("Part of your collection.",{exact:true}).waitFor();
  const original=await record(storyPage);
  await pick.selectOption("pillow");
  await note.getByText("Available through room level 5.",{exact:true}).waitFor();
  await fit(storyPage);
  await dress(storyPage);
  const firstOwned=button(closet(storyPage),"Berry pajamas");
  assert.ok(await firstOwned.evaluate(el=>el.getBoundingClientRect().bottom<innerHeight-54),"first owned outfit stays above the navigation");
  if(output)await storyPage.screenshot({path:output+"/closet-"+width+".png",animations:"disabled"});
  await button(storyPage,"‹ My Plush").click();
  await button(storyPage,"Dress up").waitFor();
  await region(storyPage,"In this space").getByRole("button",{name:/^Memories/}).click();
  const memoriesShelf=region(storyPage,"Memories shelf");
  const savedMoments=region(memoriesShelf,"Saved little moments");
  await savedMoments.waitFor();
  await region(savedMoments,"Weekly keepsake").waitFor();
  const monthlyBook=memoriesShelf.getByRole("heading",{name:"Monthly memory book",exact:true});
  await monthlyBook.waitFor();
  assert.equal(await monthlyBook.evaluate(node=>!!(document.querySelector("#pl-cozy-memories").compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING)),true,"saved moments appear before the longer monthly book");
  if(output)await storyPage.screenshot({path:output+"/memories-"+width+".png",animations:"disabled"});
  await region(storyPage,"Memories shelf").getByRole("button",{name:/^All badges/}).click();
  await storyPage.getByRole("heading",{name:"Badges",exact:true}).waitFor();
  await button(storyPage,"‹ Memories").click();
  await storyPage.getByRole("heading",{name:"Memories",exact:true}).waitFor();
  await button(nav(storyPage),"Rewards").click();
  assert.equal(await button(storyPage,"Outfit progress").count(),0);
  await button(storyPage,"Stitch Shop").click();
  await button(storyPage,"‹ Rewards").click();
  await storyPage.getByRole("heading",{name:"Rewards",exact:true}).waitFor();
  await dress(storyPage);
  await note.getByText("Part of your collection.",{exact:true}).waitFor();
  await button(closet(storyPage),"Mint pajamas").click();
  await note.getByText("Available through room level 10.",{exact:true}).waitFor();
  await fit(storyPage);
  assert.deepEqual(await record(storyPage),original,"viewing a story and previewing an outfit do not change owned items, currency or saved layouts");
  assert.deepEqual(storyEnv.errors,[]);
  await storyEnv.context.close();
  console.log(`Item story passed at ${width}px`);
 }
 for(const width of [320,390,1250]){
  const env=await device(width,true,width===1250),p=await env.newPage();
  await shop(p);
  await p.locator(".ss-top").scrollIntoViewIfNeeded();
  const ownedFilter=button(p,"My items");
  assert.ok(await ownedFilter.evaluate(el=>!el.closest("details")&&el.getBoundingClientRect().bottom<innerHeight-54),"My items is visible above the navigation without opening anything");
  for(const name of ["Seasonal","Plus collections"])assert.ok(await button(p,name).evaluate(el=>!el.closest("details")&&el.getBoundingClientRect().bottom<innerHeight-54),name+" is visible beside the main catalog");
  if(output)await p.screenshot({path:output+"/shop-discovery-"+width+".png",animations:"disabled"});
  await showAll(p);
  const cards=p.locator(".ss-products section");
  const shown=async()=>new Set(await cards.evaluateAll(els=>els.map(el=>el.getAttribute("aria-label"))));
  const date=await p.evaluate(()=>{const n=new Date();return [n.getFullYear(),String(n.getMonth()+1).padStart(2,"0"),String(n.getDate()).padStart(2,"0")].join("-")});
  const eligible=ROOM_WEARABLES.filter(x=>availableInShop(x[0],SHOP_DETAILS[x[0]],date)&&(width===1250||!SHOP_DETAILS[x[0]]?.plusCollection));
  assert.deepEqual(await shown(),new Set(eligible.map(x=>x[1])));
  await p.waitForFunction(min=>[...document.querySelectorAll('.ss-products use[href*="#wardrobe-"][href$="-front"]')].filter(u=>u.getBBox().width>0).length===min,eligible.filter(x=>x[0].startsWith("wardrobe-")).length);
  const style=(name)=>button(p.getByRole("group",{name:"Item filters"}),name);
  for(const [id,name] of WARDROBE_GROUPS.slice(1)){
    await tap(style(name));await style(name).click();await showAll(p);
    assert.deepEqual(await shown(),new Set(eligible.filter(x=>x[4]===id).map(x=>x[1])));
  }
  await style("All").click();await fit(p);
  const season=button(p.getByRole("group",{name:"Shop catalog"}),"Seasonal");
  await tap(season);await season.click();await showAll(p);
  assert.deepEqual(await shown(),new Set(eligible.filter(([id])=>seasonalLabel(id,SHOP_DETAILS[id])).map(x=>x[1])));
  await season.click();
  if(width===1250){
    await dress(p);assert.equal(await closet(p).locator(".tr-grid").getByRole("button").count(),ROOM_WEARABLES.length+2);
    for(const [,name] of ROOM_WEARABLES)await tap(button(closet(p),name));
  }else{
    const before=await record(p);
    await tryClip(p,true);
    assert.equal(await p.locator("dialog[open]").count(),0,"no blocking modal to browse");
    if(output)await p.screenshot({path:output+"/try-on-"+width+".png",animations:"disabled"});
    const expand=button(p,"Expand preview");await tap(expand);await expand.press("Enter");
    await dialog(p).waitFor();
    await dialog(p).getByText("Buttercup Clip · Nothing saved or spent.",{exact:true}).waitFor();
    const close=button(dialog(p),"Close preview");
    await tap(close);assert.ok(await close.evaluate(e=>e===document.activeElement));
    assert.deepEqual(await record(p),before);
    await p.keyboard.press("Escape");await dialog(p).waitFor({state:"hidden"});
    assert.ok(await expand.evaluate(e=>e===document.activeElement));
    await button(p,"Buy for 30 Stitches").press("Enter");await tap(button(p,"Spend 30 stitches"));
    assert.deepEqual(await record(p),before,"Review is not payment");
    await button(p,"Cancel").press("Enter");
    assert.deepEqual(await record(p),before,"Cancel leaves wear, owned and balance unchanged");
    if(width===390){
      const stale=await env.newPage();await shop(stale);await tryClip(stale);
      await button(stale,"Buy for 30 Stitches").click();
      await tryClip(p);await button(p,"Buy for 30 Stitches").click();
      await env.context.setOffline(true);
      await button(p,"Spend 30 stitches").press("Enter");
      await button(p,"Try on in My Plush").waitFor();
      await button(stale,"Spend 30 stitches").press("Enter");
      await stale.getByRole("alert").filter({hasText:/Changes cannot be saved/}).waitFor();
      await env.context.setOffline(false);
      const after=await record(p);
      assert.equal(after.spent,before.spent+30);
      assert.deepEqual(after.owned,[...before.owned,"wardrobe-clip"]);
      assert.equal(after.wear,before.wear);
      await button(p,"Try on in My Plush").click();
      await closet(p).getByText("Preview only · nothing saved or spent",{exact:true}).waitFor();
      assert.deepEqual(await record(p),after,"opening an owned item from shop previews without a write");
      await button(p,"‹ Stitch Shop").click();
      await button(p,"Browse all").click();
      assert.equal(await trigger(p).getAttribute("aria-pressed"),"true","Back restores the original shop item preview");
      await button(p,"Try on in My Plush").click();
      await button(closet(p),"Cancel preview").click();
      assert.deepEqual(await record(p),after);
      assert.equal(await svg(closet(p),"wardrobe-clip").count(),0);
      await button(closet(p),"Buttercup Clip").click();
      assert.equal(await svg(closet(p),"wardrobe-clip").count(),1);
      assert.deepEqual(await record(p),after);
      await button(closet(p),"Save outfit").click();
      assert.equal((await record(p)).wear,"wardrobe-clip");
      assert.equal(await svg(closet(p),"wardrobe-clip").count(),1);
      await p.reload();await p.locator(".pl-storybook-mascot .lp-character").waitFor();
      assert.equal(await p.locator('.pl-storybook-mascot use[href*="#wardrobe-"]').count(),0,"room styling cannot leak onto Today");
      await button(p,"Open My Plush").click();await button(p,"Dress up").click();
      assert.equal(await button(closet(p),"Buttercup Clip").getAttribute("aria-pressed"),"true");
      await button(closet(p),"No room outfit").click();
      assert.equal((await record(p)).wear,"wardrobe-clip");
      await button(closet(p),"Save outfit").click();
      assert.equal((await record(p)).wear,"");
      await button(closet(p),"Berry pajamas").click();
      await button(closet(p),"Save outfit").click();
      assert.deepEqual(await record(p),{...after,days:(await record(p)).days});
      await stale.close();
    }
  }
  if(output)await p.screenshot({path:output+"/wardrobe-"+width+".png",animations:"disabled"});
  assert.deepEqual(env.errors,[]);assert.ok(!env.writes.some(x=>/reward|mascot/.test(x)));
  await env.context.close(); console.log(width+": in-season browsing, all catalog art/targets, owned legacy items and inline try-on passed");
 }
 {
  const env=await device(390,false),p=await env.newPage();
  await shop(p);
  const old=await record(p,A),unrelated=await record(p,B);
  await button(p,"Costumes").click();await showAll(p);
  await trigger(p,"Pocket Astronaut").click();
  const expensive=region(p,"Selected item: Pocket Astronaut");await expensive.waitFor();
  assert.equal(await expensive.getByRole("button",{name:/Buy|Spend/}).count(),0);
  await button(expensive,"Save as goal").click();assert.equal((await record(p,A)).goal,"wardrobe-astro");
  await button(expensive,"Remove goal").click();
  assert.equal((await record(p,A)).spent,old.spent);assert.deepEqual((await record(p,A)).owned,old.owned);
  await p.evaluate(id=>sessionStorage.setItem("wardrobe-fixture-owner",id),B);
  await p.reload();await button(p,"Open My Plush").waitFor();
  assert.equal(await expensive.count(),0);
  await button(p,"Open My Plush").click();await button(p,"Dress up").click();
  assert.equal(await button(closet(p),"Mint pajamas").getAttribute("aria-pressed"),"true");
  assert.equal(await button(closet(p),"Star pin").count(),0);
  assert.deepEqual((await record(p,B)).owned,unrelated.owned);assert.equal((await record(p,B)).wear,unrelated.wear);
  assert.deepEqual(env.errors,[]);
  await env.context.close();console.log("Insufficient, goal, offline checkout, duplicate tab and account switch: passed.");
 }
 {
  const env=await device(390,true,false,{saved:{...prior,wear:"wardrobe-scarf",owned:[...prior.owned,"wardrobe-scarf","wardrobe-clip", "window-frost"]}}),p=await env.newPage();
  await shop(p);await tryClip(p);
  await p.locator(".ss-stage").getByText("Keeps your Moonbeam Scarf",{exact:true}).waitFor();await svg(p.locator(".ss-stage"),"wardrobe-scarf").waitFor({state:"attached"});
  await button(p,"Try on in My Plush").click();
  await closet(p).getByText("Preview only · nothing saved or spent",{exact:true}).waitFor();
  assert.equal((await record(p)).wear,"wardrobe-scarf");
  await button(closet(p),"Save outfit").click();
  assert.equal((await record(p)).wear,"wardrobe-clip");assert.equal((await record(p)).wearExtra,"wardrobe-scarf");
  assert.equal(await svg(closet(p),"wardrobe-clip").count(),1);assert.equal(await svg(closet(p),"wardrobe-scarf").count(),1);
  await button(closet(p),"Buttercup Clip").click();
  assert.equal((await record(p)).wear,"wardrobe-clip");
  await button(closet(p),"Save outfit").click();
  assert.equal((await record(p)).wear,"wardrobe-scarf");assert.equal((await record(p)).wearExtra,undefined);
  assert.deepEqual(env.errors,[]);await env.context.close();console.log("Compatible layers preview and persist; a garment can be removed on its own.");
 }
 {
  const time="2027-02-28T23:59:50-06:00";
  const seed={...prior,owned:[...prior.owned,"window-frost"],roomPacks:{A:"stars"},design:{A:{rug:"Meadow"}}};
  const env=await device(390,true,false,{time,saved:seed}),p=await env.newPage();
  await shop(p);await button(p,"For the room").click();await button(p,"Floors").click();await showAll(p);
  await trigger(p,"Frost Check").click();await button(p,"Buy for 80 Stitches").click();
  const before=await record(p);
  await p.clock.setSystemTime(new Date("2027-03-01T00:00:01-06:00"));
  await button(p,"Spend 80 stitches").click();
  await p.getByText("This collection has ended. No Stitches spent.",{exact:true}).waitFor();
  assert.deepEqual(await record(p),before);assert.equal(await trigger(p,"Frost Check").count(),0);
  await button(p,"Windows").click();await showAll(p);
  assert.equal(await trigger(p,"Frosted Porthole").count(),0);
  await button(p,"My items").click();await trigger(p,"Frosted Porthole").click();await button(p,"Preview placement in My Plush").click();
  await button(p.getByRole("group",{name:"Owned room item categories"}),"Windows").click();
  assert.equal(await p.getByRole("combobox",{name:"Owned decoration"}).locator("option").count(),1);
  const control=p.getByRole("combobox",{name:"Preview in this layout"});await control.selectOption("use");
  assert.deepEqual(await record(p),before);
  await button(p,"Save layout").click();
  const after=await record(p);
  assert.equal(after.design.A.window,"window-frost");assert.equal(after.design.A.rug,"Meadow");
  assert.deepEqual(after.layout.A,seed.layout.A);assert.deepEqual(after.roomPacks,seed.roomPacks);
  assert.deepEqual(after.owned,before.owned);assert.equal(after.spent,before.spent);
  assert.deepEqual(env.errors,[]);await env.context.close();console.log("Midnight rejects a stale seasonal confirmation; purchased window stays owned and applies safely out of season.");
 }
 {
  const env=await device(390,true,false,{fresh:true}),p=await env.newPage();
  await button(p,"Open My Plush").click();await p.locator(".tr-shell").waitFor();
  assert.equal(await p.locator(".tr-scene [data-room-position]").count(),0);
  assert.equal((await record(p)).roomStyle,"bare");
  await button(p,"Stitch Shop").click();await button(p,"Browse all").click();await button(p,"For the room").click();
  const before=await record(p);
  await trigger(p,"Night light").click();
  const initial=await p.locator('.ss-stage [title="Night light"]').getAttribute("data-room-position");
  await button(p,initial==="Left floor"?"Preview on right floor":"Preview on left floor").click();
  const changed=await p.locator('.ss-stage [title="Night light"]').getAttribute("data-room-position");
  assert.notEqual(changed,initial);assert.deepEqual(await record(p),before);
  await button(p,"Buy for 75 Stitches").click();await button(p,"Spend 75 stitches").click();
  await button(p,"Preview placement in My Plush").waitFor();
  const after=await record(p);assert.equal(after.spent,(before.spent??0)+75);assert.ok(after.owned.includes("lamp"));assert.deepEqual(after.layout,{});
  assert.deepEqual(env.errors,[]);await env.context.close();console.log("Brand-new rooms contain no props; repositioning is free, and checkout never auto-places items.");
 }
 for(const width of [320,390,1250]){
  const days=Object.fromEntries(Array.from({length:15},(_,i)=>[`2026-01-${String(i+1).padStart(2,"0")}`,{steps:1}]));
  const env=await device(width,true,false,{access:"free",saved:{...prior,roomStyle:"bare",days}}),p=await env.newPage();
  await shop(p);
  assert.equal(await trigger(p,"Honey Duffle").count(),0);
  await button(p,"Plus collections").click();
  const before=await record(p);
  for(const [set,look,rug] of [
    ["Honey Nook","Honey Duffle","Honeycomb Rug"],["Clover Club","Clover Beret","Leaf Reading Rug"],
    ["Moon Milk","Moon Snood","Cloud Nap Rug"],["Strawberry Picnic","Berry Bow","Gingham Picnic Rug"],
  ]){
    await button(p,set).click();
    await trigger(p,look).click();
    await p.locator(".ss-stage .ss-plush use").first().waitFor({state:"attached"});
    await trigger(p,rug).click();
    await p.locator(".ss-stage").getByTitle(rug,{exact:true}).waitFor({state:"attached"});
    await fit(p);
  }
  // Expanded catalog uses the same fitted mascot in the normal size and
  // enlarged preview, and previews never debit or equip unowned items.
  for(const [set, label, sprite] of [
    ["Clover Club","Daisy Hair Clip","plus-daisy-clip"],
    ["Moon Milk","Moon Pin","plus-moon-pin"],
    ["Strawberry Picnic","Picnic Bandana","plus-picnic-bandana"],
    ["Honey Nook","Waffle Snood","plus-waffle-snood"],
  ]){
    await button(p,set).click();await showAll(p);
    await trigger(p,label).click();
    const fitLayer='use[href="./assets/plush-wardrobe-stitch-v1.svg#wardrobe-stitch-'+sprite+'-front"]';
    await p.locator(".ss-stage "+fitLayer).waitFor({state:"attached"});
    const bounds=await p.locator(".ss-stage "+fitLayer).evaluate(el=>{const box=el.getBBox();return {x:box.x,y:box.y,w:box.width,h:box.height}});
    assert.ok(bounds.w>0&&bounds.h>0,sprite+" has visible vector art");
    assert.ok(bounds.x>=16&&bounds.x+bounds.w<=99&&bounds.y>=0&&bounds.y+bounds.h<=100,sprite+" stays on the original Plush artwork");
    if(sprite.includes("snood")||sprite.includes("bandana"))assert.ok(bounds.y>=74,sprite+" does not cover the smile");
    if(sprite.includes("clip")||sprite.includes("pin"))assert.ok(bounds.x>60&&bounds.y+bounds.h<40,sprite+" is anchored on the ear");
    if(width===390){
      await button(p,"Expand preview").click();
      await dialog(p).locator(fitLayer).waitFor({state:"attached"});
      await button(dialog(p),"Close preview").click();
    }
    await fit(p);
  }
  assert.equal(await p.getByRole("button",{name:/Buy for|Spend .* stitches/}).count(),0);
  assert.deepEqual(await record(p),before);
  if(width===390){
    await button(p,"Strawberry Picnic").click();
    await button(p,"About Plus").click();
    const plans=dialog(p,"About PlushLife Plus");
    await plans.waitFor();assert.ok(await plans.getByText(/handled in the Android app/).isVisible());
    await button(plans,"Close Plus plans").click();
    env.access("active");await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await trigger(p,"Berry Bow").click();
    await button(p,"Buy for 30 Stitches").click();
    env.access("expired");await button(p,"Spend 30 stitches").click();
    await p.getByText("Plus could not be verified. No Stitches spent.",{exact:true}).waitFor();
    assert.deepEqual(await record(p),before);
    env.access("active");await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await button(p,"Buy for 30 Stitches").click();await button(p,"Spend 30 stitches").click();
    await button(p,"Try on in My Plush").waitFor();
    const after=await record(p);
    assert.equal(after.spent,before.spent+30);
    assert.deepEqual(after.owned,[...before.owned,"wardrobe-stitch-plus-berry-bow"]);
    assert.equal(after.wear,before.wear);assert.deepEqual(after.layout,before.layout);
    env.access("free");await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await button(p,"Try on in My Plush").click();await button(closet(p),"Save outfit").click();
    assert.equal((await record(p)).wear,"wardrobe-stitch-plus-berry-bow");
    assert.ok(env.entitlementReads.includes("expired"));
  }
  assert.deepEqual(env.errors,[]);assert.deepEqual(env.writes.filter(path=>/verify-play-subscription|entitlements/.test(path)),[]);
  await env.context.close();console.log(`Plus collections try-on and access passed at ${width}px.`);
 }
}finally{await b.close();server.closeAllConnections();server.close();}
