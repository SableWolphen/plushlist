import assert from "node:assert/strict";
import fs from "node:fs";
import {chromium} from "playwright";
import {fixtures,returningSession,serveWww,answerSupabase,keepRealtimeLocal,SUPABASE_HOST} from "./screen-tour.mjs";

const output=process.argv[3];
if(output)fs.mkdirSync(output,{recursive:true});
const server=await serveWww();
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try{
  for(const [width,dark] of [[320,false],[390,false],[1240,true]]){
    const data=fixtures({dark_mode:dark}),requests=[],errors=[];
    for(let index=0;index<4;index++) data.tracker_tasks.push({...data.tracker_tasks[0],task_key:"tour-extra-"+index,task:"Extra routine "+index,sort_order:15+index});
    const context=await browser.newContext({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"});
    await returningSession(context);
    await keepRealtimeLocal(context);
    await context.route("**/*",r=>{
      const req=r.request(),href=req.url(),host=new URL(href).hostname;
      if(href.startsWith("http://127.0.0.1:"))return r.continue();
      if(host!==SUPABASE_HOST)return r.abort();
      requests.push([req.method(),new URL(href).pathname]);
      return answerSupabase(r,data);
    });
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto("http://127.0.0.1:"+server.address().port+"/?view=progress");
    const notebook=page.locator(".pl-progress-notebook");
    await notebook.getByRole("heading",{name:"My progress"}).waitFor();
    const period=notebook.getByRole("group",{name:"Progress period"});
    const monthButton=period.getByRole("button",{name:"Month",exact:true});
    assert.equal(await monthButton.getAttribute("aria-pressed"),"true");
    const calendar=notebook.getByRole("region",{name:"Mood and care calendar"});
    assert.equal(await period.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector(".pl-glance-month-primary"))&Node.DOCUMENT_POSITION_FOLLOWING)),true,"range chooser precedes the calendar");
    const picked=calendar.getByRole("button",{pressed:true}).first();
    await picked.waitFor();
    await picked.press("Enter");
    await calendar.getByRole("status").waitFor();
    await period.getByRole("button",{name:"Week",exact:true}).press("Enter");
    const week=notebook.getByRole("region",{name:"Week at a glance"});
    await week.getByRole("button",{name:"Previous week"}).press("Enter");
    assert.equal(await week.getByRole("button",{name:"Next week"}).isEnabled(),true);
    await period.getByRole("button",{name:"Year",exact:true}).press("Enter");
    const year=notebook.getByRole("region",{name:"Year at a glance"});
    assert.equal(await year.locator(".pl-glance-period-year button").count(),12);
    await year.locator(".pl-glance-period-year button").first().press("Enter");
    assert.equal(await monthButton.getAttribute("aria-pressed"),"true");
    await calendar.getByRole("heading",{name:/^January \d{4}$/}).waitFor();
    assert.equal(await monthButton.evaluate(button=>button===document.activeElement),true);
    await page.goto("http://127.0.0.1:"+server.address().port+"/?view=progress");
    await period.waitFor();

    assert.equal(await notebook.getByRole("region",{name:"Your routines",exact:true}).count(),0,"Goals and routines belong on Plan, not a duplicate Progress panel");
    assert.equal(await notebook.getByRole("region",{name:"Weekly progress"}).isVisible(),false);
    const views=notebook.getByRole("group",{name:"Progress views"});
    for(const [name,region] of [["Habits","Your routines"],["Wellness","Your private history"],["History","Weekly progress"],["Overview","Mood and care calendar"]]){
      await views.getByRole("button",{name,exact:true}).press("Enter");
      await notebook.getByRole("region",{name:region,exact:true}).waitFor();
      assert.equal(await notebook.locator("details details").count(),0);
      assert.equal(await notebook.getByRole("region",{name:"PlushLife Plus insights"}).count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    }
    const destinations=notebook.getByRole("group",{name:"Progress tools"});
    assert.deepEqual(await destinations.getByRole("button").allTextContents().then(labels=>labels.map(label=>label.replace("›",""))),["Activity history","Care history","My journal","Weekly reflection"]);
    assert.equal(await notebook.getByRole("region",{name:"Your private history"}).count(),0,"private history is not mounted on the overview");
    if(output){
      await destinations.scrollIntoViewIfNeeded();
      await destinations.screenshot({path:output+"/Progress - direct tools "+width+".png"});
    }
    const open=name=>destinations.getByRole("button",{name,exact:true}).press("Enter");
    const dest=name=>notebook.getByRole("region",{name,exact:true});
    const back=()=>notebook.getByRole("button",{name:"Back to Progress",exact:true}).press("Enter");
    await open("Weekly reflection");
    const reflect=dest("Weekly reflection");
    await reflect.getByRole("heading",{name:"Weekly reflection",level:1}).waitFor();
    await reflect.getByRole("heading",{name:"My weekly review"}).waitFor();
    await back();
    await destinations.getByRole("button",{name:"Weekly reflection",exact:true}).waitFor();
    assert.ok(await destinations.getByRole("button",{name:"Weekly reflection",exact:true}).evaluate(el=>document.activeElement===el),"Back restores the original Progress link before the next keypress");
    await open("My journal");
    const journal=dest("My journal");
    await journal.getByRole("tab",{name:/^Journals/}).and(journal.locator("[aria-selected=true]")).waitFor();
    await journal.getByRole("button",{name:"Write in today’s journal",exact:true}).press("Enter");
    await page.getByText(/Private journal ·/).first().waitFor();
    await page.getByRole("button",{name:/^(Write an entry|Edit entry)$/}).press("Enter");
    const journalInput=page.getByRole("textbox",{name:"Private reflection"});
    await journalInput.fill("   ");
    assert.equal(await page.getByRole("button",{name:"Save",exact:true}).last().isEnabled(),false,"Blank journal cannot award Stitches or overwrite");

    await page.goto("http://127.0.0.1:"+server.address().port+"/?view=progress");
    await open("Activity history");
    const activity=dest("Activity history");
    await activity.getByRole("region",{name:"Weekly progress",exact:true}).waitFor();
    await activity.getByText("Your care, last few months",{exact:true}).waitFor();
    await back();
    await open("Care history");
    const careHistory=notebook.getByRole("region",{name:"Your private history"});
    await careHistory.getByRole("tab",{name:/^Check-ins/}).waitFor();
    await careHistory.getByRole("tab",{name:/^Journals/}).press("Enter");
    await back();
    const entry=notebook.getByRole("button",{name:"Preview Deep Dive, Plus",exact:true});
    const overview=notebook.locator(".pl-progress-overview");
    assert.equal(await overview.locator(".pl-glance .pl-glance-month-primary").count(),1,"calendar stays visible on Overview");
    assert.equal(await notebook.getByRole("button",{name:"Memories & scrapbook",exact:true}).count(),0);
    assert.equal(await notebook.getByRole("button",{name:"Explore Plus",exact:true}).count(),0,"the overview only has one Plus doorway");
    if(output){
      await overview.getByRole("heading",{name:"My progress"}).scrollIntoViewIfNeeded();
      await page.screenshot({path:output+"/Progress - overview "+width+".png"});
    }
    await entry.press("Enter");
    const sample=notebook.getByRole("region",{name:"Deep Dive example"});
    assert.ok(await sample.getByText(/sample data/i).isVisible());
    await sample.getByRole("button",{name:"Try a sample week",exact:true}).press("Enter");
    await sample.getByRole("button",{name:"Saturday, 0 sample check-offs"}).press("Enter");
    await sample.getByRole("status").filter({hasText:"Saturday · Rest day"}).waitFor();
    await sample.getByRole("button",{name:"See my activity history",exact:true}).press("Enter");
    await activity.getByRole("region",{name:"Weekly progress",exact:true}).waitFor();
    await back();
    await entry.evaluate(button=>new Promise((resolve,reject)=>requestAnimationFrame(()=>button===document.activeElement?resolve():reject(new Error("Back should restore the invoking control")))));
    assert.ok(!requests.some(([verb,path])=>path.includes("verify-play-subscription")||path.endsWith("/entitlements")),"public preview neither checks payment nor enables gating");
    assert.equal(await notebook.getByRole("group",{name:"Deep Dive tools"}).count(),0,"personal tabs are not mounted for preview viewers");
    assert.equal(await notebook.getByText(/^Free$/).count(),0,"only Plus uses a paid-tier badge");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.ok(!requests.some(([verb,path])=> !["GET","OPTIONS","HEAD"].includes(verb) && /caregiver_links|daily_reflections|daily_progress/.test(path)),"browsing progress does not write, share, or change records");
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(width+"px: notebook doors, keyboard, actual free journal/history/goals, and non-purchasable Plus example passed.");
  }
}finally{await browser.close();server.close();}
