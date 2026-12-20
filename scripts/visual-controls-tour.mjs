import assert from "node:assert/strict";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,returningSession,serveWww,SUPABASE_HOST} from "./screen-tour.mjs";
const server=await serveWww(),base='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try{
for(const [width,dark,dino] of [[320,true,false],[390,false,false],[1240,true,true]]){
 const c=await browser.newContext({viewport:{width,height:850},serviceWorkers:"block"});await returningSession(c);await keepRealtimeLocal(c);
 const data=fixtures({dark_mode:dark,dino_theme:dino});
 await c.route("**/*",r=>r.request().url().startsWith(base)?r.continue():new URL(r.request().url()).hostname===SUPABASE_HOST?answerSupabase(r,data):r.abort());
 const p=await c.newPage();await p.goto(base+"?view=today");
 const nav=width>=1024?p.locator(".pl-desktop-navigation"):p.locator(".pl-app-bottom-nav");await nav.getByRole("button",{name:"Plan",exact:true}).click();
 const edit=p.locator(".pl-task-edit-direct").first(),icon=edit.locator(".pl-design-icon");await edit.waitFor();
 assert.ok((await edit.boundingBox()).height>=44);assert.ok((await icon.boundingBox()).width>=17);
 assert.match(await icon.evaluate(e=>getComputedStyle(e).webkitMaskImage),/icon-edit\.svg/);
 const response=await c.request.get(base+"assets/figma/icon-edit.svg");assert.ok(response.ok());
 if(dark){
  const contrast=await p.locator(".pl-plan-icon").first().evaluate(e=>{
   const s=getComputedStyle(e),L=x=>x.match(/\d+/g).slice(0,3).map(v=>v/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
   const a=L(s.color),b=L(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });assert.ok(contrast>=3,"non-text icon contrast "+contrast);
 }
 await edit.click();await p.getByRole("dialog",{name:/Edit (task|habit)/}).waitFor();
 await c.close();
 console.log("Plan Edit operates at "+width+" px, "+(dark?"dark":"light")+" mode");
}
}finally{await browser.close();await new Promise(r=>server.close(r));}
