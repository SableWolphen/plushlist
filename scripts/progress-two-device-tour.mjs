import {expandToday} from "./today-options-fixture.mjs";
// node scripts/progress-two-device-tour.mjs www
// Optional: LEGACY_WWW=/path/to/exact/old/www also checks the mixed-version boundary.
// Real Today entry points; every auth and data request is intercepted locally.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, USER_ID } from "./screen-tour.mjs";
const server=await serveWww(),base="http://127.0.0.1:"+server.address().port+"/";
let legacyServer;
if (process.env.LEGACY_WWW) {
  const original=process.argv[2];
  process.argv[2]=process.env.LEGACY_WWW;
  const legacyModule=await import("./screen-tour.mjs?legacy");
  legacyServer=await legacyModule.serveWww();
  process.argv[2]=original;
}
let browser;
const legacyKey="plushlist-pending-"+USER_ID, prefix="plushlist-intent-v2-"+USER_ID+":";
const wait=async(f,label)=>{
  for(let i=0;i<90;i++){const result=await f();if(result)return result;await new Promise(r=>setTimeout(r,100));}
  throw Error("Timed out: "+label);
};
const queued=p=>p.evaluate(prefix=>Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>JSON.parse(localStorage.getItem(k))),prefix);
const initial=()=>fixtures({});
async function device(label,data,writes,{legacy,origin=base}={}) {
  const control={offline:false,loseResponse:false};
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce",acceptDownloads:true});
  await returningSession(context);
  await keepRealtimeLocal(context);
  await context.addInitScript(({legacy,legacyKey})=>{
    if (legacy) localStorage.setItem(legacyKey,legacy);
    const online=()=>window.sessionStorage.getItem("fixture-progress-offline")!=="1";
    Object.defineProperty(Navigator.prototype,"onLine",{get:online,configurable:true});
    window.testOnline=value=>{
      sessionStorage.setItem("fixture-progress-offline",value?"0":"1");dispatchEvent(new Event(value?"online":"offline"));
    };
  },{legacy,legacyKey});
  await context.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url()),table=url.pathname.split("/").at(-1);
    const method=req.method();
    if(req.url().startsWith(origin))return route.continue();
    if(url.hostname!==SUPABASE_HOST)return route.abort();
    const reply=(value,status=200)=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(value)});
    if(table!=="daily_progress" || !["POST","PATCH"].includes(method)) return answerSupabase(route,data);
    if(control.offline) return reply({message:"Synthetic unavailable server"},403);
    const record=req.postDataJSON();
    const date=record.progress_date || url.searchParams.get("progress_date")?.slice(3);
    assert.equal(record.user_id || url.searchParams.get("user_id")?.slice(3),USER_ID);
    const previous=data.daily_progress.find(row=>row.progress_date===date);
    if(method==="POST" && previous && !url.searchParams.get("on_conflict"))return reply({code:"23505",message:"Row exists"},409);
    if(method==="PATCH" && (!previous || url.searchParams.get("updated_at")!=="eq."+previous.updated_at ||
        url.searchParams.get("completed_keys")!=="eq."+JSON.stringify(previous.completed_keys))) return reply([]);
    const row={user_id:USER_ID,progress_date:date,updated_at:new Date().toISOString(),...record};
    data.daily_progress=data.daily_progress.filter(x=>x.progress_date!==date).concat([row]);
    writes.push({label,date,method,keys:row.completed_keys});
    if(control.loseResponse){control.loseResponse=false;return reply({message:"Synthetic lost acknowledgement"},403);}
    return reply([row],method==="POST"?201:200);
  });
  const p=await context.newPage();
  p.setDefaultTimeout(12000);
  const errors=[];p.on("pageerror",error=>errors.push(error.message));
  await p.goto(origin+"?view=today");
  await p.getByRole("navigation",{name:"Main navigation"}).waitFor();
  return {p,control,context,
    close:async()=>{await context.close();assert.deepEqual(errors,[]);}
  };
}
async function taskButton(page,name,act="Done") {
  const b=page.getByRole("button",{name:act+": "+name,exact:true});
  const options=page.getByRole("button",{name:"Options",exact:true});
  await wait(async()=>await b.isVisible() || await options.isVisible(),"task controls and disclosure");
  if(!await b.isVisible())await expandToday(page);
  await b.waitFor();
  return b;
}
const action=async(...args)=>(await taskButton(...args)).click();
const keys=(data,date)=>data.daily_progress.find(row=>row.progress_date===date)?.completed_keys;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  {
    const data=initial(), date=data.daily_progress.at(-1).progress_date, writes=[];
    const [A,B]=await Promise.all([device("A",data,writes),device("B",data,writes)]);
    A.control.offline=true;await A.p.evaluate(()=>window.testOnline(false));
    await action(A.p,"Brush my teeth");
    const saved=(await queued(A.p))[0];
    assert.deepEqual(saved.edits,[{key:"tour-teeth",done:true}]);
    assert.equal(saved.progressDate,date);
    assert.equal(writes.length,0,"Offline tick does not dispatch");
    await action(B.p,"Short walk outside");
    await wait(()=>keys(data,date).includes("tour-walk"),"second device acknowledged a different task");
    await A.p.reload();
    const restarted=(await queued(A.p))[0];
    assert.equal(restarted.id,saved.id,"Offline restart did not create a second intent");
    await taskButton(A.p,"Brush my teeth","Undo");
    A.control.offline=false;await A.p.evaluate(()=>window.testOnline(true));
    await wait(async()=>writes.some(w=>w.label==="A") && !(await queued(A.p)).length,"older offline action synchronized");
    assert.deepEqual(new Set(keys(data,date)),new Set(["tour-water","tour-teeth","tour-walk"]));
    await A.close();await B.close();
  }
  {
    const data=initial(), date=data.daily_progress.at(-1).progress_date, writes=[];
    const A=await device("A",data,writes),B=await device("B",data,writes);
    A.control.offline=true;await A.p.evaluate(()=>window.testOnline(false));
    await action(A.p,"Drink a glass of water","Undo");
    assert.deepEqual((await queued(A.p))[0].edits,[{key:"tour-water",done:false}]);
    await action(B.p,"Brush my teeth");
    await wait(()=>keys(data,date).includes("tour-teeth"),"online concurrent check");
    A.control.offline=false;await A.p.evaluate(()=>window.testOnline(true));
    try {await wait(async()=>writes.some(w=>w.label==="A") && !(await queued(A.p)).length,"offline Undo synced");}
    catch (error) {console.error("Synthetic Undo diagnostic",writes,await queued(A.p),keys(data,date),await A.p.evaluate(()=>navigator.onLine));throw error;}
    assert.deepEqual(keys(data,date),["tour-teeth"],"Undo must not remove the other device's completion");
    await A.close();await B.close();
  }
  {
    const data=initial(), date=data.daily_progress.at(-1).progress_date, writes=[];
    const A=await device("A",data,writes);
    A.control.loseResponse=true;
    await action(A.p,"Brush my teeth");
    await wait(()=>keys(data,date).includes("tour-teeth"),"commit whose response was lost");
    const B=await device("B",data,writes);
    await action(B.p,"Brush my teeth","Undo");
    await wait(()=>!keys(data,date).includes("tour-teeth"),"newer undo");
    await A.p.evaluate(()=>window.testOnline(true));
    await wait(async()=> (await queued(A.p)).some(op=>op.blocked),"ambiguous earlier check held instead of replayed");
    assert.equal(writes.filter(x=>x.label==="A").length,1,"Retry did not restore the check another device just undid");
    assert.deepEqual(keys(data,date),["tour-water"]);
    await A.close();await B.close();
  }
  {
    const data=initial(), date=data.daily_progress.at(-1).progress_date, writes=[];
    const legacy=JSON.stringify([{progressDate:date,completedKeys:["tour-teeth"],taskKey:null,completed:null}]);
    const A=await device("legacy-upgrade",data,writes,{legacy});
    await A.p.evaluate(()=>window.testOnline(true));
    await A.p.getByRole("button",{name:"Open settings",exact:true}).click();
    await A.p.getByRole("button",{name:/^.*\bAccount\b.*Email, sync/}).click();
    await A.p.getByText("Waiting changes on this device",{exact:true}).click();
    await A.p.getByText(/Older or unconfirmed changes are held for review/).waitFor();
    const downloaded=A.p.waitForEvent("download");
    await A.p.getByRole("button",{name:"Download waiting changes",exact:true}).click();
    assert.equal((await downloaded).suggestedFilename(),"plushlife-waiting-changes.json");
    assert.equal(await A.p.evaluate(key=>localStorage.getItem(key),legacyKey),legacy);
    assert.equal(writes.length,0);
    assert.deepEqual(keys(data,date),["tour-water"],"Opening an older snapshot does not grant permission to replace cloud progress");
    await A.close();
  }
  if (legacyServer) {
    const data=initial(),date=data.daily_progress.at(-1).progress_date,writes=[];
    const Old=await device("old",data,writes,{origin:"http://127.0.0.1:"+legacyServer.address().port+"/"});
    const New=await device("new",data,writes);
    await action(Old.p,"Short walk outside");
    await wait(()=>keys(data,date).includes("tour-walk"),"old device writes first");
    await action(New.p,"Brush my teeth");
    await wait(()=>keys(data,date).includes("tour-teeth"),"modern client merges with older write");
    assert.deepEqual(new Set(keys(data,date)),new Set(["tour-water","tour-walk","tour-teeth"]));
    await action(Old.p,"Short walk outside","Undo");
    await wait(()=>writes.filter(w=>w.label==="old").length===2,"old device writes a stale whole-day replacement");
    assert.equal(keys(data,date).includes("tour-teeth"),false,"The old binary can still overwrite modern progress; do not promise mixed-version safety");
    await Old.close();await New.close();
    console.log("Mixed-version limit verified: new client keeps preceding old writes; a still-running unmodified old client can overwrite a newer write.");
  }
  console.log("Two-device completion tour passed: offline restart, concurrent checks, Undo, lost acknowledgement, and held legacy download.");
} finally {await browser?.close();server.close();legacyServer?.close();}
