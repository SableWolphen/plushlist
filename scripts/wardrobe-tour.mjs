// Built product journey with synthetic sessions; production network is blocked.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,serveWww,session,STORAGE_KEY,SUPABASE_HOST,USER_ID} from "./screen-tour.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";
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
const dialog=(p,name="Buttercup Clip")=>p.getByRole("dialog",{name,exact:true});
const trigger=(p,name="Buttercup Clip")=>button(region(p,name),"Try on free: "+name);
const record=(p,id=A)=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),roomKey(id));
const svg=(p,id)=>p.locator('use[href="./assets/plush-outfits.svg#'+id+'-front"]');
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
async function device(width,rich=true,allOwned=false){
  const context=await b.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,serviceWorkers:"block",reducedMotion:"reduce",timezoneId:"America/Chicago"});
  const accounts={[A]:fake(A),[B]:fake(B)};
  const mk=id=>{
    const data=fixtures({dark_mode:width===320,appearance_theme:width===320?"ocean":null,reduced_motion:true});
    for(const [key,rows] of Object.entries(data))data[key]=rows.map(row=>({...row,user_id:id}));
    if(!rich||id===B){data.daily_progress=[];data.daily_check_ins=[];}return data;
  };
  const data={[A]:mk(A),[B]:mk(B)};
  const records={[A]:rich?(allOwned?{...prior,owned:[...new Set([...prior.owned,...ROOM_WEARABLES.map(x=>x[0])])]}:prior):poor,[B]:other};
  await context.addInitScript(({token,accounts,records,keys,owner})=>{
    localStorage.setItem(token,JSON.stringify(accounts[sessionStorage.getItem("wardrobe-fixture-owner")||owner]));
    for(const id in keys)if(!localStorage.getItem(keys[id]))localStorage.setItem(keys[id],JSON.stringify(records[id]));
    const t=new Date(),m=new Date(Date.UTC(t.getFullYear(),t.getMonth(),t.getDate()-((t.getDay()+6)%7),12));
    localStorage.setItem("plushlife:weekly-kickoff-done:"+m.toISOString().slice(0,10),"1");
  },{token:STORAGE_KEY,accounts,records,keys:{[A]:roomKey(A),[B]:roomKey(B)},owner:A});
  await keepRealtimeLocal(context);
  const errors=[],writes=[];
  await context.route("**/*",route=>{
    const req=route.request(),u=new URL(req.url());
    if(req.url().startsWith(base))return route.continue();
    if(u.hostname!==SUPABASE_HOST)return route.abort();
    const id=(req.headers().authorization||"").endsWith(accounts[B].access_token)?B:A;
    if(["POST","PATCH","DELETE"].includes(req.method())&&!u.pathname.startsWith("/auth"))writes.push(u.pathname);
    if(u.pathname==="/auth/v1/user"&&req.method()==="GET")return route.fulfill({json:accounts[id].user,headers:{"access-control-allow-origin":"*"}});
    return answerSupabase(route,data[id]);
  });
  const newPage=async()=>{const p=await context.newPage();p.setDefaultTimeout(13000);p.on("pageerror",e=>errors.push(e.message));await p.goto(base+"?view=today");await button(p,"Open My Plush").waitFor();return p;};
  return {context,newPage,errors,writes};
}
async function shop(p){await button(p,"Open My Plush").click();await button(nav(p),"Rewards").click();await button(p,"Shop with Stitches").click();await button(p,"Wearables").click();await trigger(p).waitFor();await p.waitForLoadState("networkidle");}
async function dress(p){await button(nav(p),"My Plush").click();await button(p,"Dress my plush").click();await closet(p).waitFor();}
async function tap(e){const r=await e.boundingBox();assert.ok(r&&r.width>=44&&r.height>=44,`Target size: ${JSON.stringify(r)}`);}
async function fit(p){assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));}
async function tryClip(p,kbd=false){await tap(trigger(p));if(kbd)await trigger(p).press("Enter");else await trigger(p).click();await dialog(p).waitFor();assert.equal(await svg(dialog(p),"wardrobe-clip").count(),1);}
try{
 for(const width of [320,390,1250]){
  const env=await device(width,true,width===1250),p=await env.newPage();
  await shop(p);
  const cards=p.locator(".rh-list.tb-shop .rh-item");
  const shown=()=>cards.evaluateAll(els=>els.map(el=>el.getAttribute("aria-label")));
  assert.deepEqual(await shown(),ROOM_WEARABLES.map(x=>x[1]));
  await p.waitForFunction(()=>Array.from(document.querySelectorAll('.tb-shop use[href*="#wardrobe-"][href$="-front"]')).filter(u=>u.getBBox().width>0).length===44);
  const style=(name)=>button(p.getByRole("group",{name:"Wearable styles"}),name);
  for(const [id,name] of WARDROBE_GROUPS.slice(1)){
    await tap(style(name));await style(name).click();
    assert.deepEqual(await shown(),ROOM_WEARABLES.filter(x=>x[4]===id).map(x=>x[1]));
  }
  await style("All").click();assert.equal(await cards.count(),48);await fit(p);
  if(width===1250){
    await dress(p);assert.equal(await closet(p).getByRole("button").count(),50);
    for(const [,name] of ROOM_WEARABLES)await tap(button(closet(p),name));
  }else{
    const before=await record(p);
    await tryClip(p,true);
    if(output)await p.screenshot({path:output+"/try-on-"+width+".png",animations:"disabled"});
    assert.equal(await dialog(p).getByText("Preview only. No Stitches spent.",{exact:true}).count(),1);
    await tap(button(dialog(p),"Close try-on"));
    assert.ok(await button(dialog(p),"Close try-on").evaluate(e=>e===document.activeElement));
    assert.deepEqual(await record(p),before);
    await button(dialog(p),"Review · 30 stitches").press("Enter");
    await tap(button(dialog(p),"Spend 30 stitches"));
    assert.deepEqual(await record(p),before,"Review is not payment");
    await button(dialog(p),"Cancel").press("Enter");
    await p.keyboard.press("Escape");await dialog(p).waitFor({state:"hidden"});
    assert.ok(await trigger(p).evaluate(e=>e===document.activeElement));
    assert.deepEqual(await record(p),before,"closing leaves wear, owned and balance unchanged");
    if(width===390){
      const stale=await env.newPage();await shop(stale);await tryClip(stale);
      await button(dialog(stale),"Review · 30 stitches").click();
      await tryClip(p);await button(dialog(p),"Review · 30 stitches").click();
      await env.context.setOffline(true);
      await button(dialog(p),"Spend 30 stitches").press("Enter");
      await dialog(p).getByText("Yours · No cost to use",{exact:true}).waitFor();
      await button(dialog(stale),"Spend 30 stitches").press("Enter");
      await dialog(stale).getByRole("alert").filter({hasText:/did not spend any Stitches|No stitches spent/}).waitFor();
      await env.context.setOffline(false);
      const after=await record(p);
      assert.equal(after.spent,before.spent+30);
      assert.deepEqual(after.owned,[...before.owned,"wardrobe-clip"]);
      assert.equal(after.wear,before.wear);
      await button(dialog(p),"Use in My Plush").click();
      await button(closet(p),"Buttercup Clip").click();
      assert.equal((await record(p)).wear,"wardrobe-clip");
      assert.equal(await svg(closet(p),"wardrobe-clip").count(),1);
      await p.reload();await p.locator(".pl-storybook-mascot .lp-character").waitFor();
      assert.equal(await p.locator('.pl-storybook-mascot use[href*="#wardrobe-"]').count(),0,"a room outfit cannot appear on the Today mascot");
      await button(p,"Open My Plush").click();await button(p,"Dress my plush").click();
      assert.equal(await button(closet(p),"Buttercup Clip").getAttribute("aria-pressed"),"true");
      await button(closet(p),"No room outfit").click();assert.equal((await record(p)).wear,"");
      await button(closet(p),"Berry pajamas").click();
      assert.deepEqual(await record(p),{...after,days:(await record(p)).days});
      await stale.close();
    }
  }
  if(output)await p.screenshot({path:output+"/wardrobe-"+width+".png",animations:"disabled"});
  assert.deepEqual(env.errors,[]);assert.ok(!env.writes.some(x=>/reward|mascot/.test(x)));
  await env.context.close(); console.log(width+": all 44 visible, art, targets, categories and legacy behavior");
 }
 const env=await device(390,false),p=await env.newPage();
 await shop(p);
 const old=await record(p,A),unrelated=await record(p,B);
 await trigger(p,"Pocket Astronaut").click();
 const expensive=dialog(p,"Pocket Astronaut");await expensive.waitFor();
 assert.equal(await expensive.getByRole("button",{name:/Review|Spend/}).count(),0);
 await button(expensive,"Save as goal").click();assert.equal((await record(p,A)).goal,"wardrobe-astro");
 await button(expensive,"Remove goal").click();
 assert.equal((await record(p,A)).spent,old.spent);assert.deepEqual((await record(p,A)).owned,old.owned);
 await p.evaluate(id=>sessionStorage.setItem("wardrobe-fixture-owner",id),B);
 await p.reload();await button(p,"Open My Plush").waitFor();
 assert.equal(await expensive.count(),0);
 await button(p,"Open My Plush").click();await button(p,"Dress my plush").click();
 assert.equal(await button(closet(p),"Mint pajamas").getAttribute("aria-pressed"),"true");
 assert.equal(await button(closet(p),"Star pin").count(),0);
 assert.deepEqual((await record(p,B)).owned,unrelated.owned);assert.equal((await record(p,B)).wear,unrelated.wear);
 assert.deepEqual(env.errors,[]);
 await env.context.close();console.log("Insufficient, goal, offline checkout, duplicate tab and account switch: passed.");
}finally{await b.close();server.closeAllConnections();server.close();}
