// Signed-in built UI with synthetic records only. Every theme uses the same
// Toybox design without changing the saved appearance choice or mascot.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST } from './screen-tour.mjs';

const require=createRequire(import.meta.url);
const { APPEARANCE_THEMES }=require('../assets/plush-content.js');
const modes=['none',...APPEARANCE_THEMES.map(theme=>theme.id),'dino','baby'];
const artNames=['warm','lavender','pink','mint','peach','night','strawberry','cloud','garden','ocean','autumn','snow','galaxy','lemonade','dino','baby'];
const requested=process.env.PLUSH_THEME_PREVIEW;
const patchNames=['sun','lavender','heart','clover','peach','moon','berry','cloud','leaf','shell','maple','snowflake','star','lemon','footprint','bow'];
const selection=requested?modes.filter(theme=>requested.split(',').includes(theme)):modes;
const server=await serveWww();
const base='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
const shots=process.argv[3];
if(shots) await fs.mkdir(shots,{recursive:true});
const luminance=rgb=>{
  const channels=rgb.match(/[\d.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
};
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
try {
  for(const [dark,modesForWidth,width] of [[false,selection,390],[true,selection,320]]) {
    for(const theme of modesForWidth) {
      const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
      try {
        await returningSession(ctx);
        await keepRealtimeLocal(ctx);
        const themePrefs={dark_mode:dark,appearance_theme:['none','dino','baby'].includes(theme)?null:theme,
          dino_theme:theme==='dino',nickname_style:theme==='baby'?'baby':null};
        const data=fixtures(themePrefs);
        const teeth=data.tracker_tasks.find(t=>t.task_key==='tour-teeth');
        teeth.tiny_label='Rinse your mouth';
        await ctx.route('**/*',route=>{
          const url=route.request().url();
          if(url.startsWith(base))return route.continue();
          if(new URL(url).hostname!==SUPABASE_HOST)return route.abort();
          return answerSupabase(route,data);
        });
        const p=await ctx.newPage(), errors=[];
        p.on('pageerror',e=>errors.push(e.message));
        p.setDefaultTimeout(7000);
        await p.goto(base+'?view=today');
        const label=theme+(dark?' dark':' light');
        const banner=p.locator('.pl-storybook-banner');
        const highlight=p.locator('[data-toybox-home] [data-list-next=true]');
        const listDone=highlight.getByRole('button',{name:/^Done:/});
        await listDone.waitFor();
        const listTarget=await listDone.boundingBox();
        assert.ok(listTarget && listTarget.height>=44 && listTarget.width>=44,label+' keeps a full tap target in the grouped list');
        await p.getByRole('button',{name:'Options',exact:true}).click();
        await p.getByRole('button',{name:'Single step',exact:true}).click();
        await p.keyboard.press('Escape');
        const hero=p.locator('[data-toybox-home] .pl-today-hero > li[data-focused-step=true]');
        const done=hero.getByRole('button',{name:/^Done:/});
        await done.waitFor();
        const expected=theme==='baby'&&dark?'baby-night':theme;
        assert.equal(await p.locator('#main-content').getAttribute('data-pl-world'),expected,label+' uses chosen world');
        const shell=p.locator("#main-content");
        const backdrop=await shell.evaluate(node=>getComputedStyle(node).backgroundImage);
        const artwork=artNames[modes.indexOf(theme)]+".webp";
        assert.ok(backdrop.includes("/felt-backgrounds/"+artwork),label+" chooses the correct bundled backdrop");
        const loaded=await p.evaluate(async file=>{
          const url=new URL("./assets/felt-backgrounds/"+file,document.baseURI);
          const image=new Image();
          image.src=url.href;
          try{await image.decode();return [image.naturalWidth,image.naturalHeight];}catch{return null;}
        },artwork);
        assert.ok(loaded&&loaded[0]>=340&&loaded[1]>=240,label+" art decodes locally");
        if(theme==="none"&&!dark){
          await shell.evaluate(node=>node.dataset.plBackdrop="plain");
          assert.doesNotMatch(await shell.evaluate(node=>getComputedStyle(node).backgroundImage),/felt-backgrounds/);
          await shell.evaluate(node=>delete node.dataset.plBackdrop);
          await p.emulateMedia({forcedColors:"active"});
          assert.equal(await shell.evaluate(node=>getComputedStyle(node).backgroundImage),"none");
          await p.emulateMedia({forcedColors:"none"});
        }

        assert.match(await banner.locator('h1').evaluate(e=>getComputedStyle(e).fontFamily),/Quicksand/,label+' has rounded Toybox lettering');
        // The banner's CSS minimum is 78px. Let fonts and lazy parts settle, allow
        // half a pixel of layout rounding, and report the size if it is short.
        await p.evaluate(()=>document.fonts?.ready);
        const bannerHeight=await p.waitForFunction(()=>{const h=document.querySelector('.pl-storybook-banner')?.getBoundingClientRect().height||0;return h>=77.5&&h;},null,{timeout:3000})
          .then(h=>h.jsonValue()).catch(async()=>(await banner.boundingBox()).height);
        assert.ok(bannerHeight>=77.5,label+' has Toybox framing (banner '+bannerHeight+'px)');
        const sky=banner.locator('.pl-storybook-sky');
        if(theme==='none'&&!dark) {
          assert.equal(await sky.locator('svg:has(#pl-toybox-sunrise)').count(),1);
          assert.equal(await banner.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(247, 207, 172)');
        } else {
          assert.match(await sky.locator('img').getAttribute('src'),/\/worlds\/.+\.svg$/,label+' keeps its scene');
          assert.equal(await sky.evaluate(e=>getComputedStyle(e).borderTopWidth),'0px',label+' has no frame around its scene');
        }
        assert.equal(await hero.evaluate(e=>getComputedStyle(e).borderTopStyle),'dashed',label+' stitches Next up');
        const patch=banner.locator('.pl-felt-theme-patch');
        assert.equal(await patch.getAttribute('data-patch'),patchNames[modes.indexOf(theme)],label+' has its own applique');
        assert.equal(await patch.getAttribute('aria-hidden'),'true');
        assert.equal(await patch.evaluate(e=>getComputedStyle(e).pointerEvents),'none');
        const pb=await patch.boundingBox(),settings=await banner.getByRole('button',{name:'Open settings'}).boundingBox();
        assert.ok(pb&&pb.width>20&&pb.x+pb.width<=settings.x+6,label+' patch stays behind the mascot, without covering the Settings hit target');
        const pocket=await p.getByRole('region',{name:"Today's checklist"}).evaluate(e=>{const x=getComputedStyle(e);return [x.outlineStyle,x.outlineWidth,x.backgroundImage]});
        assert.deepEqual(pocket.slice(0,2),['dashed','2px'],label+' uses a stitched pocket');
        assert.doesNotMatch(pocket[2],/radial-gradient/,label+' omits the all-over dots');
        const raised=await done.evaluate(e=>getComputedStyle(e).boxShadow);
        assert.match(raised,/inset.*inset/,label+' has a tactile primary button');
        const box=await done.boundingBox();
        assert.ok(box&&box.height>=44&&box.width>=44,label+' keeps a full tap target');
        const badge=p.getByRole('navigation',{name:'Main navigation',exact:true}).locator('button[aria-current="page"]');
        assert.match(await badge.evaluate(e=>getComputedStyle(e).boxShadow),/inset/,label+' raises the selected badge');

        const c=await done.evaluate(e=>{ const s=getComputedStyle(e);return [s.color,s.backgroundColor] });
        assert.ok(contrast(...c)>=4.5,label+' readable primary action '+c.join(' on '));
        assert.deepEqual(await p.getByRole('navigation',{name:'Main navigation',exact:true}).locator(':scope > button').allTextContents(),['Today','Plan','Care','Progress','Guardian']);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' Today does not spill');
        const show=shots&&['none','garden','meadow','pink','galaxy','ocean'].includes(theme);
        if(show)await p.screenshot({path:path.join(shots,theme+'-'+(dark?'dark':'light')+'-today.png'),animations:'disabled'});
        await p.getByRole('button',{name:'Progress',exact:true}).click();
        const month=p.locator('.pl-glance-month-primary');
        await month.waitFor();
        assert.ok((await shell.evaluate(node=>getComputedStyle(node).backgroundImage)).includes("/felt-backgrounds/"+artwork),label+" carries the same backdrop to Progress");
        assert.equal(await month.evaluate(e=>getComputedStyle(e).borderTopStyle),'dashed',label+' stitches the month card');
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' Progress does not spill');
        if(show)await p.screenshot({path:path.join(shots,theme+'-'+(dark?'dark':'light')+'-progress.png'),animations:'disabled'});
        const testSurface=async surface=>{
          await surface.waitFor();
          const style=await surface.evaluate(e=>{
            const computed=getComputedStyle(e);
            return {edge:computed.outlineStyle,weave:computed.backgroundImage,ink:computed.color,paper:computed.backgroundColor};
          });
          assert.equal(style.edge,'dashed',label+' has sewn outline');
          assert.match(style.weave,/repeating-linear-gradient/,label+' has shared Felt fabric');
          // Composite header gradient uses two theme backgrounds, not a flat color.
          if(style.paper!=='rgba(0, 0, 0, 0)')assert.ok(contrast(style.ink,style.paper)>=4.5,label+' surface text is readable');
          assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' stays inside viewport');
        };
        const nav=p.getByRole('navigation',{name:'Main navigation',exact:true});
        for(const [tab,heading] of [['Plan','.pl-plan-heading'],['Care','.pl3-care-head']]) {
          await nav.getByRole('button',{name:tab,exact:true}).click();
          await testSurface(p.locator(heading));
        }
        await p.getByRole('region',{name:'Guardian support',exact:true}).getByRole('button',{name:'Open Guardian',exact:true}).click();
        await testSurface(p.locator('.pl-calm-relationship-heading'));
        if(['none','garden','galaxy'].includes(theme)){
          await nav.getByRole('button',{name:'Today',exact:true}).click();
          await p.getByRole('button',{name:'Open My Plush',exact:true}).click();
          const room=p.getByRole('region',{name:'My Plush and Rewards'});
          await testSurface(room.locator('.tb-heading').first());
          const doors=room.getByRole('navigation',{name:'My Plush and Rewards'});
          await doors.getByRole('button',{name:'Rewards',exact:true}).click();
          await testSurface(room.locator('.rh-wallet'));
          await doors.getByRole('button',{name:'My Plush',exact:true}).click();
          await room.getByRole('button',{name:'Stitch Shop',exact:true}).click();
          await testSurface(room.locator('.ss-stage'));
          await p.goto(base+'?view=today');
          await p.getByRole('button',{name:'Open settings',exact:true}).click();
          await testSurface(p.locator('.pl-settings-workspace .pl-settings-card').first());
          await p.getByRole('button',{name:/Appearance & comfort/}).click();
          await testSurface(p.locator('.pl-settings-heading').first());
        }
        assert.deepEqual(errors,[],label+' has no page errors');
        console.log(label+': all five tabs keep the same Felt materials and selected palette.');
      } finally {await ctx.close();}
    }
  }
} finally {await browser.close();server.close();}
