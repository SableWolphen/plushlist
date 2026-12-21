import assert from "node:assert/strict";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,returningSession,serveWww,SUPABASE_HOST} from "./screen-tour.mjs";
const server=await serveWww(),base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try{
  const ctx=await browser.newContext({viewport:{width:320,height:760},isMobile:true,hasTouch:true,serviceWorkers:"block",timezoneId:"UTC"});
  const data=fixtures({timezone:"UTC"});
  data.daily_progress=[];data.daily_check_ins=[];data.private_notes=[];data.user_achievements=[];
  await returningSession(ctx);await keepRealtimeLocal(ctx);
  await ctx.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.request().url().startsWith("https://"+SUPABASE_HOST+"/")?answerSupabase(r,data):r.abort());
  const p=await ctx.newPage();
  p.setDefaultTimeout(8000);
  const button=(e,name)=>e.getByRole("button",{name,exact:true});
  await p.goto(base+"?view=today");
  await button(p,"Open My Plush").click();
  await button(p.getByRole("region",{name:"In this space"}),"Stitch Shop").click();
  await p.getByRole("heading",{name:"Stitch Shop",exact:true}).waitFor();
  await button(p.getByRole("group",{name:"Shop catalog"}),"For the room").click();
  await button(p,"Browse all").click();
  await button(p.getByRole("group",{name:"Item filters"}),"Furniture").click();
  const product=name=>p.getByRole("region",{name,exact:true});
  for(let n=0;n<15&&!await product("Quilted Daybed").isVisible();n++){
    const more=button(p,"Show more items");
    if(!await more.isVisible())break;
    await more.click();
  }
  await product("Quilted Daybed").getByText("625 Stitches · Save-up item",{exact:true}).waitFor();
  await product("Peach Cushion").getByText("25 Stitches",{exact:true}).waitFor();
  await button(product("Quilted Daybed"),"Preview Quilted Daybed").click();
  const selected=p.getByRole("region",{name:"Selected item: Quilted Daybed"});
  await selected.getByText(/more Stitches needed/).waitFor();
  assert.equal(await button(selected,"Buy for 625 Stitches").count(),0);
  const before=await p.locator(".ss-wallet").innerText();
  await button(selected,"Save as goal").click();
  await p.getByRole("status").filter({hasText:"No Stitches spent."}).waitFor();
  assert.equal(await p.locator(".ss-wallet").innerText(),before);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  console.log("320px: starter still 25, save-up item 625, cannot overspend, saving changes no balance.");
}finally{await browser.close();server.closeAllConnections();server.close();}
