import {seedDailyReflectionSeen} from "./daily-reflection-fixture.mjs";
import {expandToday,todayOptions} from "./today-options-fixture.mjs";
// Run after web:sync with the same Playwright dependency as screen-tour.mjs.
// Local fixtures only. Exercise the shipped lazy chunks with no real account.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fixtures, returningSession, verifyTabBar, session, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, STORAGE_KEY, USER_ID} from "./screen-tour.mjs";
import {trails} from "../src/plushworld.mjs";
import {companionAccountKey} from "../src/companion-account-storage.mjs";
const out=path.resolve(process.argv[3]||"plushworld-tour");
fs.mkdirSync(out,{recursive:true});
const server=await serveWww(), base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for (const width of [390,320]) {
    const dark=width===320;
    const context=await browser.newContext({viewport:{width,height:800},isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:dark?"reduce":"no-preference"});
    const data=fixtures({dark_mode:dark,appearance_theme:dark?"ocean":null,reduced_motion:dark});
    if(dark)data.caregiver_links=[1,2].map(n=>({
      id:"link-"+n,owner_user_id:USER_ID,caregiver_email:"friend"+n+"@example.invalid",
      label:"Friend "+n,active:true,accepted_at:"2026-07-01",can_use_together:true
    }));
    const errors=[],writes=[];
    await returningSession(context);
    await context.addInitScript(key=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({days:{},owned:["plant"],layout:{A:{"Left floor":"plant"}},roomPacks:{A:"stars",B:"beach"}}));
      window.__closedSleepSounds=0;
      const Audio=window.AudioContext || window.webkitAudioContext;
      if(!Audio)return;
      const close=Audio.prototype.close;
      Audio.prototype.close=function(){window.__closedSleepSounds++;return close.call(this);};
    },companionAccountKey("room:v1",USER_ID));
    await context.route("https://"+SUPABASE_HOST+"/**",route=>{
      const req=route.request();
      if(["PUT","POST","PATCH","DELETE"].includes(req.method()))writes.push({url:req.url(),body:req.postData()});
      return answerSupabase(route,data);
    });
    await keepRealtimeLocal(context);
    const tab=await context.newPage();
    tab.setDefaultTimeout(8500);
    tab.on("pageerror",error=>errors.push(error.message));
    const btn=name=>tab.getByRole("button",{name,exact:typeof name==="string"});
    const click=name=>btn(name).first().click();
    const heading=name=>tab.getByRole("heading",{name,exact:true}).first().waitFor();
    const room=()=>tab.evaluate(key=>JSON.parse(localStorage.getItem(key)),companionAccountKey("room:v1",USER_ID));
    const shot=async title=>{
      const overflow=await tab.evaluate(()=>document.scrollingElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,title+" overflow "+overflow);
      assert.deepEqual(errors,[]);
      await tab.screenshot({path:path.join(out,width+"-"+title+".png"),fullPage:true});
    };
    try{
      await tab.goto(base+"?view=today");
      await btn("Open My Plush").waitFor();
      assert.equal(await btn("Explore PlushWorld").count(),0);
      await tab.locator('#main-content[data-pl-dark="'+dark+'"]').waitFor();
      await verifyTabBar(tab,5);
      await shot("today");
      await btn("Dress up Plush").click();
      await heading("Outfits");
      await tab.getByRole("region",{name:"Room outfits",exact:true}).waitFor();
      await btn(/My Plush/).filter({hasText:"‹"}).click();
      await tab.getByRole("button",{name:"Today",exact:true}).click();
      await btn("Open My Plush").waitFor();
      if(!dark){
        const change=async()=>{
          await btn("Daily check-in").click();
          await tab.getByRole("group",{name:"Day size",exact:true}).waitFor();
        };
        const close=async size=>{
          await tab.getByRole("button",{name:size,exact:true,pressed:true}).waitFor();
          await btn("Close daily check-in").click();
        };
        await change();
        await tab.locator("[data-plushlife-day-type=tiny]").click();
        await close("Tiny");
        await heading("Tiny Day complete");
        assert.equal(await tab.locator(".pl-storybook-check").count(),0);
        await expandToday(tab);
        assert.equal(await tab.locator(".pl-storybook-check").count(),5);
        await expandToday(tab,false);
        await change();
        await tab.locator("[data-plushlife-day-type=soft]").click();
        await close("Soft");
        await tab.getByText("1 of 2 done",{exact:true}).waitFor();
        await change();
        await tab.locator("[data-plushlife-day-type=rest]").click();
        await close("Rest");
        await heading("Today is for rest");
        assert.equal(await tab.locator(".pl-storybook-check").count(),0);
        assert.ok(Object.values((await room()).days).some(d=>d.rest));
        await change();
        await tab.locator("[data-plushlife-day-type=full]").click();
        await close("Full");
        await tab.getByText("1 of 5 done",{exact:true}).waitFor();
      }
      await todayOptions(tab);
      await click("2 min timer");
      await click(/Start softly/);
      await tab.waitForTimeout(1600);
      await click("Pause");
      await todayOptions(tab);
      await click("2 min timer");
      await btn("Open paused timer").waitFor();
      await click("Close timer");
      await click("Open My Plush");
      await click(/^Memories/);
      await click(/^Past adventures/);
      await heading("Past adventures");
      await tab.getByRole("navigation",{name:"Past adventure destinations"}).waitFor();
      assert.equal(await tab.locator(".pw-map,.pw-path").count(),0);
      assert.equal(await tab.locator("#weekly-kickoff-title").count(),0);
      await shot("past-adventures");
      const back=async()=>{await click("‹ Past adventures");await heading("Past adventures");};
      assert.equal(await btn("Dreamland").count(),0);
      for(const place of trails){
        console.log(width,place.id);
        await click(place.title);
        await heading(place.title);
        await shot(place.id);
        if(place.id==="cottage"){
          await tab.getByLabel("Favorite snack").selectOption("Warm toast");
          await tab.getByLabel("Weather outside our window").selectOption("Rain");
          assert.equal((await room()).snack,"Warm toast");
        }
        if(place.id==="dream"){
          assert.equal(await tab.getByLabel("Choose a story").count(),0);
          await tab.getByLabel("Stop after").selectOption("5");
          await click("Play sounds");
          await btn("Stop sounds").waitFor();
          const closedBefore=await tab.evaluate(()=>window.__closedSleepSounds);
          await back();
          await tab.waitForFunction(n=>window.__closedSleepSounds===n+1,closedBefore);
          assert.equal(await btn("Stop sounds").count(),0);
          await click("Sleep sounds");
          await btn("Tuck my plush in").waitFor();
        }
        if(place.id==="garden"){
          await click(/My Habit Studio/);
          await click("Together");
          await tab.locator("summary",{hasText:"Try a sample routine"}).click();
          await click("Evening routine");
          await click("Pause routine");
          await click("Continue routine");
          await click("Next or skip");
          await shot("routine");
        }
        if(place.id==="forest"){
          await click("Continue saved timer");
          await click("Resume");
          await click(/I’m done/);
          await click("I made a start");
          assert.ok(Object.values((await room()).days).some(d=>d.focus>0));
          assert.ok(!writes.some(w=>w.url.includes("/daily_progress")&&w.body?.includes("tour-teeth")));
        }
        if(place.id==="beach"){
          await click("Overwhelmed");
          await click("I took a moment");
          await click("Yes");
          await click("Choose another moment");
          await click("Browse guided programs");
          await click(/Build confidence/);
          await click("I tried it");
          await click("Skip");
          await click("Next practice");
          await shot("guide");
          assert.equal((await room()).courses.confidence.count,1);
          assert.deepEqual(Object.values((await room()).helpfulness),["yes"]);
          assert.ok(!writes.some(w=>/helpfulness|confidence|settle|Warm toast/.test(w.body||"")));
        }
        if(place.id==="camp")await click("Meet Robin");
        await back();
      }
      assert.equal(await btn(/Memory Quilt|Read a quilt story/).count(),0);
      await click(/Stitch workshop/);
      await tab.getByLabel("Make a piece").selectOption("1");
      await click(/Craft for/);
      await click("Spend 40 stitches");
      await click("Wear this");
      // Text on the selected button must stay readable during the switch,
      // including the first frame after putting an item on.
      const contrast=await btn("Put away").evaluate(el=>{
        const css=getComputedStyle(el);
        const luminance=value=>{
          const [r,g,b]=value.match(/[0-9.]+/g).slice(0,3).map(channel=>{
            const v=Number(channel)/255;
            return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);
          });
          return .2126*r+.7152*g+.0722*b;
        };
        const a=luminance(css.color),b=luminance(css.backgroundColor);
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      });
      assert.ok(contrast>=4.5,"Workshop selected state contrast "+contrast);
      await shot("craft");
      await click("Go to My Plush");
      await tab.locator(".tr-scene .pw-cut1").waitFor();
      await shot("room");
      const roomNav=tab.getByRole("navigation",{name:"My Plush and Rewards"});
      assert.deepEqual(await roomNav.locator("button").allTextContents(),["My Plush","Rewards"]);
      await click("Stitch Shop");
      await heading("Stitch Shop");
      await roomNav.getByRole("button",{name:"My Plush"}).click();
      await click("Spend time together");
      assert.equal(await btn("Explore PlushWorld").count(),0);
      await click("‹ My Plush");
      await click(/^Memories/);
      await click(/^Past adventures/);
      await tab.getByRole("navigation",{name:"Past adventure destinations"}).waitFor();
      await roomNav.getByRole("button",{name:"My Plush"}).click();
      assert.equal(await tab.getByText(/Room packs/i).count(),0);
      const before=await room();
      await click(/^Decorate$/);
      await tab.getByText("Choose another layout or change its look",{exact:true}).click();
      await click("B");
      await tab.getByLabel("Wallpaper").selectOption("Mint");
      assert.equal((await room()).slot,undefined);
      await click("Save layout");
      await tab.getByText("Layout B saved.",{exact:true}).waitFor();
      assert.deepEqual((await room()).roomPacks,before.roomPacks);
      await tab.locator(".tr-scene").scrollIntoViewIfNeeded();
      await shot("legacy-style");
      await tab.reload();
      await btn("Open My Plush").waitFor();
      assert.equal(await btn("Explore PlushWorld").count(),0);
      const saved=await room();
      assert.equal(saved.buddy,"nest");
      assert.equal(saved.patches,undefined);
      assert.equal(saved.accessory,"cloth-1-0");
      assert.equal(saved.sky,"Rain");
      assert.deepEqual(saved.roomPacks,{A:"stars",B:"beach"});
      assert.equal(saved.slot,"B");
      assert.equal(saved.design.B.wall,"Mint");
      assert.deepEqual(saved.owned,before.owned);
      assert.deepEqual(saved.layout,before.layout);
      assert.equal(saved.spent,before.spent);
      await tab.goto(base+"?view=today");
      await click("Open My Plush");
      await click(/^Memories/);
      await tab.getByRole("heading",{name:/My world ·/}).waitFor();
      await tab.getByText(/of your last 1 rated practice helpful/).waitFor();
      await click("Past adventures");
      await click("Together Park");
      await click("Open Guardian");
      await tab.getByRole("navigation",{name:"Guardian sections"}).waitFor();
      if(dark){
        await click("+ Add");
        await click(/Garden quest/);
        await tab.getByLabel("Cozy Corner with").selectOption("link-2");
        await click("+ Add");
        assert.equal(await tab.locator('textarea[aria-label^="Write a"]').inputValue(),"");
        await click(/Forest quest/);
        await click("Add to corner");
        await tab.getByText(/Added to your Cozy Corner/).waitFor();
        const sent=writes.filter(w=>w.url.includes("/rest/v1/together_items"));
        assert.equal(sent.length,1);
        const msg=JSON.parse(sent[0].body);
        assert.equal(msg.caregiver_link_id,"link-2");
        assert.match(msg.body,/Forest quest/);
      }
      await shot("guardian");
      if(dark){
        await tab.locator(".pl-calm-guardian-tabs").getByText("People").click();
        await tab.locator(".pl-guardian-person-row").nth(1).click();
        const sharing=tab.getByLabel("Guardian sharing",{exact:true});
        const chooser=sharing.getByRole("combobox",{name:"Choose a Guardian"});
        assert.equal(await chooser.inputValue(),"link-2");
        await sharing.getByText("friend2@example.invalid",{exact:true}).waitFor();
        assert.equal(await sharing.getByText("friend1@example.invalid",{exact:true}).count(),0);
        await chooser.selectOption("link-1");
        await sharing.getByText("friend1@example.invalid",{exact:true}).waitFor();
        assert.equal(await sharing.getByText("friend2@example.invalid",{exact:true}).count(),0);
        assert.equal(writes.filter(w=>w.url.includes("/rest/v1/caregiver_links")).length,0);
        await shot("permissions");
      }
      await tab.goto(base+"?view=care");
      await click("Calming exercises");
      await click("Guided programs");
      await click(/Build confidence/);
      await tab.getByText(/Practice 2 of 5/).waitFor();
      await shot("care");
      await click("Urgent help & crisis resources");
      await tab.getByText("PlushLife is a gentle self-care tool.",{exact:false}).first().waitFor();
      assert.deepEqual(errors,[]);
      console.log(width,"saved progress, timer, care, Studio and 8 places passed");
    }catch(error){
      await tab.screenshot({path:path.join(out,width+"-failure.png"),fullPage:true});
      console.error(errors,(await tab.locator("body").innerText()).slice(-700));
      throw error;
    }finally{await context.close();}
  }
  // A private note may be quite long. It only appears on request, never on a
  // Guardian or Care screen. The editor has to be usable with Progress folded.
  const context=await browser.newContext({viewport:{width:320,height:740},isMobile:true,hasTouch:true,serviceWorkers:"block",timezoneId:"America/Chicago"});
  const data=fixtures({reduced_motion:true,nickname_style:"baby",baby_voice:"motherly"});
  data.caregiver_links=[{id:"week-link",owner_user_id:USER_ID,caregiver_email:"friend@example.invalid",
    label:"Friend",active:true,accepted_at:"2026-07-01",can_use_together:true}];
  const previous="My private plan for last week", current="Pack a sketchbook";
  data.weekly_intentions=[
    {user_id:USER_ID,week_start:"2026-12-07",body:previous},
    {user_id:USER_ID,week_start:"2026-12-14",body:current}
  ];
  await context.clock.install({time:new Date("2026-12-14T10:00:00-06:00")});
  await seedDailyReflectionSeen(context,{owners:[USER_ID],timezone:"America/Chicago",clock:"2026-12-14T10:00:00-06:00"});
  await context.addInitScript(([key,value])=>localStorage.setItem(key,value),[STORAGE_KEY,JSON.stringify(session())]);
  await keepRealtimeLocal(context);
  let failSave=true;
  const notes=[];
  await context.route("https://"+SUPABASE_HOST+"/**",route=>{
    const req=route.request();
    if(req.url().includes("/rest/v1/weekly_intentions?")&&req.method()==="POST"){
      notes.push(req.postDataJSON());
      if(failSave)return route.fulfill({status:403,json:{message:"Offline fixture"}});
      data.weekly_intentions[1]=req.postDataJSON();
    }
    return answerSupabase(route,data);
  });
  const tab=await context.newPage();
  tab.setDefaultTimeout(8000);
  const errors=[];
  tab.on("pageerror",e=>errors.push(e.message));
  try{
    await tab.goto(base+"?view=today");
    const invite=tab.getByRole("dialog",{name:"Your week with Plush"});
    await invite.waitFor();
    const note=tab.getByText(previous,{exact:true}).first();
    assert.equal(await note.isVisible(),false);
    assert.ok(await invite.evaluate(el=>el.matches(":modal")));
    await invite.getByRole("button",{name:"Look back",exact:true}).click();
    await note.waitFor();
    await tab.keyboard.press("Escape");
    await tab.getByRole("button",{name:"Care",exact:true}).first().click();
    await invite.waitFor({state:"detached"});
    const acknowledged = await tab.evaluate(id=>{
      const key="plushlife:weekly-kickoff-done:2026-12-14";
      return [localStorage.getItem(key),localStorage.getItem(key+":"+id)];
    },USER_ID);
    assert.deepEqual(acknowledged,[null,"1"]);
    await tab.locator(".pl3-care-people button").click();
    await tab.getByRole("navigation",{name:"Guardian sections"}).waitFor();
    assert.equal(await invite.count(),0);
    assert.equal(await note.isVisible(),false);
    await tab.getByRole("button",{name:"Today",exact:true}).first().click();
    await tab.getByRole("button",{name:"Options",exact:true}).waitFor();
    assert.equal(await note.isVisible(),false);
    assert.equal(await invite.count(),0);
    await tab.getByRole("button",{name:"Progress",exact:true}).first().click();
    await tab.getByRole("button",{name:"My weekly intention",exact:true}).click();
    const field=tab.getByRole("textbox",{name:"Weekly intention",exact:true});
    await field.waitFor();
    assert.equal(await field.inputValue(),current);
    await tab.waitForFunction(()=>document.activeElement?.id==="weekly-intention-draft");
    const next="Draw a little after lunch";
    await field.fill(next);
    const save=tab.getByRole("button",{name:"Save intention",exact:true});
    await save.click();
    await tab.getByRole("alert").filter({hasText:/try again/i}).waitFor();
    assert.equal(await field.inputValue(),next);
    failSave=false;
    await save.click();
    await field.waitFor({state:"hidden"});
    await tab.getByRole("dialog",{name:"Intention saved"}).getByRole("button",{name:"Done"}).click();
    await tab.reload();
    await tab.getByRole("button",{name:"Progress",exact:true}).first().click();
    await tab.getByRole("button",{name:"My weekly intention",exact:true}).click();
    await field.waitFor();
    assert.equal(await field.inputValue(),next);
    await field.fill("Unfinished draft");
    await tab.keyboard.press("Escape");
    await tab.getByRole("button",{name:"Keep writing"}).click();
    assert.equal(await field.inputValue(),"Unfinished draft");
    const handled=await tab.evaluate(()=>{
      const e=new KeyboardEvent("keydown",{key:"Escape"}); document.dispatchEvent(e); return e.plushlifeHandled;
    });
    assert.ok(handled);
    await tab.getByRole("button",{name:"Discard draft"}).click();
    assert.equal(notes.length,2);
    for(const item of notes){
      assert.equal(item.body,next);assert.equal(item.user_id,USER_ID);assert.equal(item.week_start,"2026-12-14");
    }
    assert.deepEqual(errors,[]);
    console.log("Monday privacy, direct editor, failed save and retry passed");
  }catch(error){
    await tab.screenshot({path:path.join(out,"week-failure.png")});
    console.error(errors,(await tab.locator("body").innerText()).slice(0,550));throw error;
  }finally{await context.close();}
}finally{await browser.close();server.close();}
