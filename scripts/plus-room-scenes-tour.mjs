import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,serveWww,session,STORAGE_KEY,SUPABASE_HOST,USER_ID,verifyTabBar} from "./screen-tour.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";
import {roomSceneKey} from "../src/plus-room-scenes.mjs";

const A=USER_ID,B="00000000-0000-4000-8000-000000000304", roomKey=owner=>companionAccountKey("room:v1",owner);
const baseRecord={days:{},slot:"A",layout:{A:{"Left floor":"chair","Right floor":"decor-little-lamp"}},design:{A:{wall:"wall-rose-check",window:"window-round"}},owned:["chair","decor-little-lamp","wall-rose-check","window-round","wardrobe-scarf"],spent:90,wear:"wardrobe-scarf"};
const server=await serveWww(),base=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const out=process.argv[3];
if(out)await fs.mkdir(out,{recursive:true});
const button=(p,name)=>p.getByRole("button",{name,exact:true});
const room=p=>p.getByRole("region",{name:"My Plush and Rewards",exact:true});
const panel=p=>p.getByRole("region",{name:"Room scenes",exact:true});
const weather=(p,id)=>p.locator(`[data-room-window-weather="${id}"]`);
const read=(p,key)=>p.evaluate(k=>localStorage.getItem(k),key);
const capture=async(p,name)=>{if(out)await p.screenshot({path:path.join(out,name+".png"),animations:"disabled"});};
const createSession=id=>{
  const s=session();s.user={...s.user,id,email:id===A?"rooms-fixture-a@example.invalid":"rooms-fixture-b@example.invalid"};
  const [header,body,last]=s.access_token.split(".");
  s.access_token=[header,Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(body,"base64url")),sub:id,email:s.user.email})).toString("base64url"),last].join(".");
  return s;
};
async function open(width,{member=false,legacy=false}={}){
  const ctx=await browser.newContext({viewport:{width,height:865},hasTouch:width<600,isMobile:width<600,reducedMotion:"reduce",serviceWorkers:"block"});
  const sessions={[A]:createSession(A),[B]:createSession(B)};
  const data={...fixtures({dark_mode:width===320,appearance_theme:width===320?"ocean":null,reduced_motion:true}),daily_progress:[],daily_check_ins:[]};
  const second=structuredClone(data);for(const rows of Object.values(second))for(const row of rows)row.user_id=B;
  second.tracker_profiles[0].display_name="Jamie";
  const record={...baseRecord,...(legacy?{}:{roomStyle:"bare"})};
  const legacyRecord={...baseRecord,owned:["chair","decor-little-lamp","wardrobe-scarf"],design:{A:{}}};
  await ctx.addInitScript(({key,sessions,a,b,ra,rb,records,savedScene})=>{
    const owner=sessionStorage.getItem("room-fixture-identity")||a;
    localStorage.setItem(key,JSON.stringify(sessions[owner]));
    if(!localStorage.getItem(ra))localStorage.setItem(ra,JSON.stringify(records[a]));
    if(!localStorage.getItem(rb))localStorage.setItem(rb,JSON.stringify(records[b]));
    // A copied preference is never proof of membership.
    if(!localStorage.getItem(savedScene))localStorage.setItem(savedScene,"golden");
    const now=new Date(),monday=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7),12));
    localStorage.setItem("plushlife:weekly-kickoff-done:"+monday.toISOString().slice(0,10),"1");
  },{key:STORAGE_KEY,sessions,a:A,b:B,ra:roomKey(A),rb:roomKey(B),records:{[A]:record,[B]:legacyRecord},savedScene:roomSceneKey(A)});
  await keepRealtimeLocal(ctx);
  let mode=member?"active":"free";
  const trace=[],errors=[];
  await ctx.route("**/*",route=>{
    const req=route.request(),url=new URL(req.url()),method=req.method();
    if(req.url().startsWith(base))return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    const owner=(req.headers().authorization||"").endsWith(sessions[B].access_token)?B:A;
    const respond=(json,status=200)=>route.fulfill({json,status,headers:{"access-control-allow-origin":"*","cache-control":"no-store"}});
    if(url.pathname==="/auth/v1/user")return respond(sessions[owner].user);
    if(url.pathname.includes("/verify-play-subscription"))assert.fail("Preview/save must never make a billing call");
    if(url.pathname==="/rest/v1/entitlements"&&method!=="OPTIONS"){
      assert.equal(method,"GET");
      assert.equal(url.searchParams.get("user_id"),"eq."+owner);
      assert.match(url.searchParams.get("product_id"),/plushlife_plus:plus-yearly/);
      assert.match(url.searchParams.get("expires_at"),/^gt\./);
      trace.push({owner,mode,method});
      if(mode==="error")return respond({message:"No connection"},503);
      const row={user_id:owner,provider:"google_play",product_id:"plushlife_plus:plus-yearly",status:"active",last_verified_at:new Date(Date.now()-1000).toISOString(),expires_at:new Date(Date.now()+8640000).toISOString()};
      return respond(owner!==A||mode==="free"?[{...row,user_id:owner===A?B:A}]:[{...row,status:mode}]);
    }
    return answerSupabase(route,owner===A?data:second);
  });
  const p=await ctx.newPage();p.setDefaultTimeout(11000);p.on("pageerror",error=>errors.push(error.message));
  const startup=async()=>{await p.goto(base+"?view=today",{waitUntil:"networkidle"});await button(p,"Open My Plush").click();await room(p).getByRole("heading",{name:"My Plush",exact:true}).waitFor();};
  await startup();
  return {ctx,p,errors,trace,mode:value=>{mode=value;},startup};
}
const choose=p=>room(p).getByRole("button",{name:/^Lighting$/});
const furniture=async p=>{
  assert.equal(await room(p).getByTitle("Reading chair",{exact:true}).count(),1);
  assert.equal(await room(p).getByTitle("Honey Floor Lamp",{exact:true}).count(),1);
  assert.equal(await room(p).locator('.tr-scene use[href$="#wardrobe-scarf-front"]').count(),1);
};
try{
  for(const width of [320,390,1240]){
    const {ctx,p,errors,trace,mode,startup}=await open(width,{member:width!==320,legacy:width===390});
    if(width<600)await verifyTabBar(p,5);
    const baseRoom=await read(p,roomKey(A));
    if(width===320){
      assert.equal(await weather(p,"golden").count(),0);
      await choose(p).click();
      await button(panel(p),"Starry dusk").press("Enter");
      await weather(p,"dusk").waitFor({state:"attached"});
      await furniture(p);
      assert.equal(await panel(p).getByRole("button",{name:"Use this scene",exact:true}).count(),0);
      await panel(p).getByText(/Saving a scene requires verified Plus/).waitFor();
      assert.equal(await weather(p,"dusk").evaluate(svg=>getComputedStyle(svg).animationName),"none");
      assert.ok(await weather(p,"dusk").evaluate(svg=>svg.getBBox().width>120));
      await capture(p,"320-preview");
      await button(panel(p),"‹ My Plush").click();
      assert.equal(await weather(p,"dusk").count(),0);
      assert.equal(await read(p,roomSceneKey(A)),"golden");
      assert.equal(await read(p,roomKey(A)),baseRoom);
    }else{
      await weather(p,"golden").waitFor({state:"attached"});
      await furniture(p);
      await choose(p).press("Enter");
      await button(panel(p),"Rainy window").press("Enter");
      await weather(p,"rainy").waitFor({state:"attached"});
      assert.equal(await read(p,roomSceneKey(A)),"golden");
      const checks=trace.length;
      await button(panel(p),"Use this scene").press("Enter");
      await panel(p).getByText("Rainy window saved on this device.",{exact:true}).waitFor();
      assert.equal(trace.length,checks+1,"saving must fetch fresh entitlement");
      assert.equal(await read(p,roomSceneKey(A)),"rainy");
      assert.equal(await read(p,roomKey(A)),baseRoom);
      await capture(p,`${width}-verified`);
      await button(panel(p),"‹ My Plush").click();
      await weather(p,"rainy").waitFor({state:"attached"});
      await startup();
      await weather(p,"rainy").waitFor({state:"attached"});
      await choose(p).click();
      await button(panel(p),"Starry dusk").click();
      await weather(p,"dusk").waitFor({state:"attached"});
      mode("revoked");
      await button(panel(p),"Use this scene").click();
      await panel(p).getByText("Plus could not be verified. No room preference was changed.",{exact:true}).waitFor();
      assert.equal(await read(p,roomSceneKey(A)),"rainy");
      assert.equal(await read(p,roomKey(A)),baseRoom);
      assert.equal(await panel(p).getByRole("button",{name:"Use this scene",exact:true}).count(),0);
      if(width===390){
        await p.evaluate(owner=>sessionStorage.setItem("room-fixture-identity",owner),B);
        await startup();
        assert.equal(await weather(p,"rainy").count(),0);
        await choose(p).click();
        await button(panel(p),"Golden afternoon").click();
        await panel(p).getByText(/Saving a scene requires verified Plus/).waitFor();
        assert.ok(await trace.some(r=>r.owner===B));
        assert.equal(await read(p,roomSceneKey(A)),"rainy");
        assert.equal(await read(p,roomSceneKey(B)),null);
        assert.equal(await panel(p).getByRole("button",{name:"Use this scene",exact:true}).count(),0);
      }
      if(width===1240){
        mode("active");
        await p.evaluate(()=>window.dispatchEvent(new Event("focus")));
        await button(panel(p),"Use my usual view").waitFor();
        await ctx.setOffline(true);
        await panel(p).getByText("Plus couldn’t be verified. You can still preview every scene.",{exact:true}).waitFor();
        assert.equal(await panel(p).getByRole("button",{name:"Use this scene",exact:true}).count(),0);
        assert.equal(await read(p,roomSceneKey(A)),"rainy");
        await ctx.setOffline(false);
        await button(panel(p),"Use my usual view").waitFor();
        await button(panel(p),"Use my usual view").click();
        await panel(p).getByText("Your usual room view is back.",{exact:true}).waitFor();
        assert.equal(await read(p,roomSceneKey(A)),null);
      }
    }
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+"px: actual Room entry, three static scenes, owner-gated save, safe fallback and unchanged owned room.");
  }
}finally{await browser.close();server.closeAllConnections();server.close();}
