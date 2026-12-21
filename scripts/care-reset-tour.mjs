import {strict as assert} from "node:assert";
import fs from "node:fs";
import {chromium} from "playwright";
import {fixtures,returningSession,serveWww,answerSupabase,keepRealtimeLocal,SUPABASE_HOST} from "./screen-tour.mjs";
const output=process.argv[3];
if(output)fs.mkdirSync(output,{recursive:true});
const server=await serveWww();
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try{
 for(const [width,dark] of [[320,false],[390,true],[1240,false]]){
  const data=fixtures({dark_mode:dark,large_text:width===320}); const writes=[],errors=[];
  const native=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600,serviceWorkers:"block"});
  await returningSession(native);
  await keepRealtimeLocal(native);
  await native.route("**/*",r=>{
   if(r.request().url().startsWith("http://127.0.0.1:"))return r.continue();
   if(new URL(r.request().url()).hostname!==SUPABASE_HOST)return r.abort();
   if(!["GET","OPTIONS","HEAD"].includes(r.request().method()))writes.push(new URL(r.request().url()).pathname);
   return answerSupabase(r,data);
  });
  const page=await native.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror",e=>errors.push(e.message));
  const base="http://127.0.0.1:"+server.address().port+"/";
  await page.goto(base+"?view=care");
  const b=name=>page.getByRole("button",{name,exact:true}).first();
  const group=page.getByRole("group",{name:"Care sections"});
  await group.waitFor();
  assert.deepEqual(await group.getByRole("button").evaluateAll(nodes=>nodes.map(el=>el.getAttribute("aria-label"))),["Reset","Sleep"]);
  assert.ok(await b("Reset").getAttribute("aria-describedby"));
  assert.ok(await b("Sleep").getAttribute("aria-describedby"));
  const checkin = b("Log my mood Save a private check-in");
  await checkin.press("Enter");
  const checkinPage=page.getByRole("region",{name:"How are you today?",exact:true});
  await checkinPage.getByRole("button",{name:"Close",exact:true}).click();
  await checkinPage.waitFor({state:"hidden"});
  assert.equal(await page.locator(".pl-care-daily-check").count(),1);
  assert.equal(await b("Reset").getAttribute("aria-pressed"),"true");
  await b("Start breathing").waitFor();
  await b("My comforts").waitFor();
  assert.equal(await page.locator(".pl-reset-feelings").count(),0);
  await page.getByRole("region",{name:"One-minute Reset"}).getByRole("heading",{name:"Take a 60-second Reset"}).waitFor();
  await b("Write in your journal").press("Enter");
  const journal=page.getByRole("region",{name:"PlushJournal",exact:true});
  await journal.getByText(/Private journal ·/).waitFor();
  await journal.getByRole("button",{name:"Write an entry",exact:true}).waitFor();
  assert.ok(!writes.some(x=>/private_notes|caregiver_links/.test(x)), "Opening your journal does not write or share");
  await journal.getByRole("button",{name:"Close PlushJournal",exact:true}).click();
  await journal.waitFor({state:"hidden"});
  await b("My comforts").press("Enter");
  await page.getByRole("region",{name:"Comfort tools"}).waitFor();
  assert.equal(await page.getByRole("navigation",{name:"Cozy Space choices"}).count(),0);
  await b("Close comforts").press("Enter");
  assert.equal(await page.locator("button:focus").innerText(),"My comforts");
  await b("Urgent help & crisis resources").waitFor();
  await b("A quiet minute").waitFor({state:"hidden"});
  if(output)await page.screenshot({path:output+"/care-main-"+width+".png"});
  await b("Calming exercises").press("Enter");
  await page.locator("h3:focus").filter({hasText:"Calming exercises"}).waitFor();
  await b("A quiet minute").waitFor();
  await b("Guided programs").waitFor();
  if(output)await page.screenshot({path:output+"/care-more-"+width+".png"});
  const allChoices=page.locator(".pl-care-feeling");
  const calm=b("I feel calm");
  await calm.waitFor();
  const firstChoices=await allChoices.allTextContents();
  await b("More ways I might feel").press("Enter");
  const expandedChoices=await allChoices.allTextContents();
  assert.ok(expandedChoices.length>firstChoices.length);
  assert.deepEqual(expandedChoices.slice(0,firstChoices.length),firstChoices);
  await b("Show fewer").press("Enter");
  assert.deepEqual(await allChoices.allTextContents(),firstChoices);
  assert.ok(!writes.some(x=>/daily_check_ins/.test(x)), "Care recommendations do not record moods");
  assert.ok(await allChoices.first().isVisible());
  await calm.press("Enter");
  assert.equal(await calm.getAttribute("aria-pressed"),"true");
  await page.getByText("A soft place to start",{exact:true}).waitFor();
  await b("Browse all exercises").press("Enter");
  await page.locator("h3:focus").filter({hasText:"Calming exercises"}).waitFor();
  // Real resources UI with a web protocol interceptor or a fake Android
  // dialer bridge. Nothing here can reach a phone or emergency service.
  await page.evaluate(pretendAndroid=>{
    window.__urgentIntentTest=[];
    if(pretendAndroid){
      const cap=window.Capacitor||{};
      window.Capacitor={...cap,getPlatform:()=>"android",Plugins:{...cap.Plugins,
        PlayExtras:{openSafetyDialer:async ({number})=>{
          window.__urgentIntentTest.push("dial:"+number);
          if(number==="988")throw new Error("No dialer available in synthetic fixture");
        }}
      }};
    }
    document.addEventListener("click",e=>{
      const link=e.target.closest("a");
      const href=link?.getAttribute("href")||"";
      if(/^(tel|sms):/.test(href)){e.preventDefault();window.__urgentIntentTest.push(href);}
    },true);
  },dark);
  const intents=()=>page.evaluate(()=>window.__urgentIntentTest);
  await b("Urgent help & crisis resources").press("Enter");
  const emergency=page.getByRole("dialog",{name:"💙 PlushSafety"});
  await emergency.waitFor();
  const phone=()=>emergency.getByRole(dark?"button":"link",{name:"Open phone app",exact:true});
  const assertStart=async()=>{
    // The web link schedules confirmation teardown after forwarding the
    // browser's default dialer click. Wait for that real UI transition first.
    await emergency.getByRole("button",{name:"Call 911",exact:true}).waitFor();
    assert.equal(await emergency.locator("a[href^='tel:']").count(),0);
  };
  await assertStart();
  assert.deepEqual(await intents(),[]);
  await b("Call 911").press("Enter");
  const confirmation=emergency.getByRole("group",{name:"Open the phone app for 911?"});
  await confirmation.waitFor();
  assert.ok(await confirmation.getByText(/won’t place a call/).isVisible());
  await confirmation.locator("button:focus").filter({hasText:"Cancel"}).waitFor();
  assert.deepEqual(await intents(),[]);
  await confirmation.getByRole("button",{name:"Cancel",exact:true}).press("Enter");
  await assertStart();
  assert.deepEqual(await intents(),[]);
  await b("Call 911").click();
  if(!dark) await phone().waitFor();
  await phone().click();
  await assertStart();
  assert.deepEqual(await intents(),[dark?"dial:911":"tel:911"]);
  await b("Call 988").click();
  if(!dark) await phone().waitFor();
  await phone().click();
  assert.deepEqual(await intents(),dark?["dial:911","dial:988"]:["tel:911","tel:988"]);
  if(dark){
    await confirmation.waitFor({state:"hidden"});
    await emergency.getByRole("status").getByText(/Couldn’t open the phone app/).waitFor();
    assert.equal(await emergency.locator("a[href^='tel:']").count(),0,"Native failure never falls back to an external call link");
  }
  assert.equal(await emergency.locator("a[href='https://findahelpline.com']").count(),1);
  await b("Close 💙 PlushSafety").press("Enter");
  await emergency.waitFor({state:"hidden"});
  await b("Urgent help & crisis resources").press("Enter");
  await assertStart();
  await b("Close 💙 PlushSafety").press("Enter");
  await b("Focus timer").press("Enter");
  await page.getByRole("dialog",{name:"Gentle timer"}).waitFor();
  await b("Close timer").press("Enter");
  await b("Sleep").press("Enter");
  await b("Sleep").and(page.locator("[aria-pressed=true]")).waitFor();
  assert.equal(await b("Start breathing").count(),0);
  assert.equal(await b("My comforts").count(),0);
  await b("Urgent help & crisis resources").waitFor();
  await b("Reset").press("Enter");
  await b("My comforts").waitFor();
  assert.equal(await b("Care history").count(),0,"Care history opens from Progress");
  if(output)await page.screenshot({path:output+"/reset-"+width+".png"});
  if (!(await page.locator(".pl-reset-feelings").count())) await b("Calming exercises").press("Enter");
  await b("A quiet minute").press("Enter");
  await page.getByRole("heading",{name:"What feels closest?",exact:true}).waitFor();
  await b("Wide awake").press("Enter");
  await b("Sleep sounds").waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  await page.goto(base+"?view=progress");
  await page.locator(".pl-progress-notebook").getByRole("button",{name:"Care history",exact:true}).press("Enter");
  const records=page.getByRole("region",{name:"Your private history"});
  await records.waitFor();
  await records.getByRole("tab",{name:/Check-ins/}).waitFor();
  await records.getByRole("tab",{name:/Journals/}).press("Enter");
  await records.getByRole("tabpanel",{name:"Journal history"}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  if(output)await page.screenshot({path:output+"/history-"+width+".png"});
  assert.ok(!writes.some(x=>/caregiver_links|daily_reflections|daily_progress/.test(x)),"visiting history and navigating do not write or share");
  assert.deepEqual(errors,[]);
  await native.close();
  console.log(width+"px "+(dark?"dark":"light")+": Reset, Sleep, keyboard, private Progress history and no sharing verified.");
 }
}finally{await browser.close();server.close();}
