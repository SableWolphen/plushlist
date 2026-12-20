import assert from "node:assert/strict";
import {chromium} from "playwright";
import {answerSupabase,fixtures,keepRealtimeLocal,returningSession,serveWww,SUPABASE_HOST} from "./screen-tour.mjs";

const server=await serveWww(),base="http://127.0.0.1:"+server.address().port+"/";
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
try {
  for(const [width,dark,theme] of [[320,true,null],[390,false,"pink"],[390,true,"ocean"]]){
    const ctx=await browser.newContext({viewport:{width,height:845},hasTouch:true,isMobile:true,serviceWorkers:"block"});
    await returningSession(ctx);await keepRealtimeLocal(ctx);
    const data=fixtures({dark_mode:dark,appearance_theme:theme});
    await ctx.route("**/*",r=>{
      const url=new URL(r.request().url());
      if(r.request().url().startsWith(base))return r.continue();
      return url.hostname===SUPABASE_HOST ? answerSupabase(r,data) : r.abort();
    });
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
    const contrast=control=>control.evaluate(el=>{
      const bg=getComputedStyle(el).backgroundColor;
      const fg=getComputedStyle(el.querySelector('small')||el).color;
      const getColor=value=>{
        const canvas=document.createElement("canvas");canvas.width=canvas.height=1;
        const c=canvas.getContext("2d");c.fillStyle=value;c.fillRect(0,0,1,1);
        return [...c.getImageData(0,0,1,1).data].slice(0,3);
      };
      const luminance=color=>getColor(color).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
        .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
      const [a,b]=[luminance(fg),luminance(bg)].sort((x,y)=>y-x);
      return (a+.05)/(b+.05);
    });
    await p.goto(base+"?view=today");
    const settings=p.getByRole("button",{name:"Open settings",exact:true});
    await settings.waitFor();
    assert.equal(await settings.innerText(),"Settings");
    assert.ok(await settings.evaluate(el=>el.getBoundingClientRect().height>=44&&el.scrollWidth<=el.clientWidth));
    assert.ok(await contrast(settings)>=4.5,"Settings label is readable");
    await p.goto(base+"?view=care");
    const care=p.getByRole("group",{name:"Care sections"});
    for(const label of ["Reset","Sleep"]){
      const tab=care.getByRole("button",{name:label,exact:true});
      await tab.click();
      assert.equal(await tab.getAttribute("aria-pressed"),"true");
      assert.ok(await contrast(tab)>=4.5,label+" selected text is readable");
    }
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(errors,[]);
    await ctx.close();
    console.log(width+"px "+(dark?"dark":"light")+" "+(theme??"default")+": Settings and both selected Care labels meet measured contrast.");
  }
}finally{await browser.close();server.close();}
