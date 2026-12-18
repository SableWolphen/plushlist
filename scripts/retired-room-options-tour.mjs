// Built app proof: retired pickers stay hidden without deleting legacy choices.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST, USER_ID} from "./screen-tour.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";

const server=await serveWww();
const base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const key=companionAccountKey("room:v1",USER_ID);
const legacy={
  days:{},roomPacks:{A:"stars",B:"beach"},layout:{A:{"Right shelf":"bear"}},design:{A:{rug:"Meadow"}},
  owned:["bear","pjs"],patches:{0:0,99:1},blanket:99,storyVoice:"Quiet",favorite:"A bedtime story",spent:80,
};
const note="A small bedtime note from your Guardian.";
try {
  for(const width of [320,390,1240]){
    const context=await browser.newContext({viewport:{width,height:880},isMobile:width<600,hasTouch:width<600,serviceWorkers:"block",reducedMotion:"reduce"});
    const data=fixtures({dark_mode:width===320});
    data.caregiver_links=[{id:"human",owner_user_id:USER_ID,caregiver_email:"friend@example.invalid",label:"Friend",active:true,accepted_at:"2026-07-01",can_send_notes:true}];
    data.support_notes=[{id:"note",is_read:true,owner_user_id:USER_ID,caregiver_name:"Friend",body:note,created_at:"2026-12-17T18:00:00Z"}];
    const noteWrites=[];
    await returningSession(context);
    await context.addInitScript(([key,state])=>{if(localStorage.getItem(key)===null)localStorage.setItem(key,state);},[key,JSON.stringify(legacy)]);
    await context.route("**/*",route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.url().startsWith(base))return route.continue();
      if(url.hostname!==SUPABASE_HOST)return route.abort();
      if(url.pathname.endsWith("/support_notes") && !["GET","HEAD","OPTIONS"].includes(req.method()) && !(req.method()==="PATCH" && req.postDataJSON()?.is_read===true))noteWrites.push(req.method());
      return answerSupabase(route,data);
    });
    await keepRealtimeLocal(context);
    const page=await context.newPage(), errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(9500);
    const noPickers=async()=>assert.equal(await page.getByText(/Room packs|Star cabin|Bedtime stor(?:y|ies)|Choose a story/i).count(),0);
    await page.goto(base+"?view=today");
    await page.getByRole("button",{name:"Open My Plush",exact:true}).click();
    const room=page.getByRole("region",{name:"My Plush and Rewards"});
    await room.getByRole("heading",{name:"My Plush",exact:true}).waitFor();
    await noPickers();
    await room.getByRole("button",{name:"Decorate",exact:true}).click();
    await room.getByRole("heading",{name:"Decorate my room",exact:true}).waitFor();
    await room.locator('.tr-bedroom image[href$="/galaxy.svg"]').waitFor({state:"attached"});
    await noPickers();
    await room.getByRole("navigation",{name:"My Plush and Rewards"}).getByRole("button",{name:"My Plush",exact:true}).click();
    await room.getByRole("button",{name:"Dress up",exact:true}).click();
    assert.equal(await room.getByRole("combobox",{name:"Bedtime blanket"}).inputValue(),"99");
    await noPickers();
    await page.goto(base+"?view=care");
    await page.getByRole("button",{name:"Sleep",exact:true}).click();
    await page.getByRole("button",{name:/Gentle Rain/}).waitFor();
    await noPickers();
    await page.goto(base+"?view=guardian");
    await page.getByText(note,{exact:true}).first().waitFor();
    await noPickers();
    assert.deepEqual(noteWrites,[]);
    const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    for(const property of Object.keys(legacy).filter(name=>name!=="days")) assert.deepEqual(saved[property],legacy[property],property);
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(width+"px: no retired picker; Star cabin, saved blanket, Sleep sounds and personal Guardian note remain.");
  }
} finally {await browser.close();server.closeAllConnections?.();server.close();}
