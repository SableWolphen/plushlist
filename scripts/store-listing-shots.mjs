#!/usr/bin/env node
// Google Play listing artwork.
//
// Opens the built web app (www/) with the same pretend account as the screen
// tour (nothing reaches the real database), captures the screens the store
// listing shows, then lays each one out as a 1080 x 1920 phone screenshot with
// a short caption, plus a 1024 x 500 feature graphic.
//
// Usage: node scripts/store-listing-shots.mjs www store-listing/2026-12

import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { fixtures, returningSession, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST } from "./screen-tour.mjs";

const OUT = path.resolve(process.argv[3] || "store-listing/2026-12");
const RAW = path.join(OUT, "raw");
const VIEWPORT = { width: 390, height: 720 };

// Order is the order on Google Play. The first three carry the story.
const SHOTS = [
  { name: "01-today", url: "?view=today", title: "Start with one small step", sub: "Today shows the next thing you can do" },
  { name: "02-plush", url: "?view=today", click: ["Open My Plush"], hide: "What Plus adds", title: "Earn Stitches for your plush", sub: "Dress them up and decorate their room" },
  { name: "03-progress", url: "?view=progress", title: "Progress without streak pressure", sub: "A break never erases what you did" },
  { name: "04-plan", url: "?view=week", click: ["Checklist"], title: "Plan habits, tasks and reminders", sub: "Your whole week, gently laid out" },
  { name: "05-care", url: "?view=care", title: "Take a calm moment", sub: "Breathing, grounding and wind-down sounds" },
  { name: "06-guardian", url: "?view=guardian", scroll: 300, hide: "Back to Care", title: "Invite a real person, if you want", sub: "You choose what they see" },
  { name: "07-themes", themes: [false, true], title: "Cozy in light or dark", sub: "Pick a world that feels like you" },
];

async function capture(browser, base, url, prefs, file, click, hide, scroll) {
  const data = fixtures(prefs);
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: "block", reducedMotion: "reduce" });
  try {
    await returningSession(context);
    await context.route(`https://${SUPABASE_HOST}/**`, (route) => answerSupabase(route, data));
    await keepRealtimeLocal(context);
    const tab = await context.newPage();
    await tab.goto(base + url, { waitUntil: "load", timeout: 45000 });
    await tab.waitForSelector('nav[aria-label="Main navigation"]', { timeout: 30000 }).catch(() => {});
    if (click) {
      const selector = [].concat(click).flatMap((l) => [`button[aria-label="${l}"]:visible`, `button:visible:text-is("${l}")`]).join(", ");
      await tab.locator(selector).first().click({ timeout: 10000 });
    }
    await tab.waitForTimeout(3000);
    if (hide) {
      // A card that advertises something not on sale yet stays out of store art.
      await tab.evaluate((text) => {
        // A plain link or button is hidden by itself; otherwise the outermost card that starts with the text.
        const link = [...document.querySelectorAll("button, a")].find((el) => el.textContent.trim() === text);
        if (link) { link.style.visibility = "hidden"; return; }
        for (const el of document.querySelectorAll("section, article, details, div")) {
          if (el.children.length && el.textContent.trim().startsWith(text) && el.getBoundingClientRect().height < 600) { el.style.display = "none"; break; }
        }
      }, hide);
    }
    if (scroll) {
      await tab.evaluate((y) => { const pane = document.querySelector("#main-content"); (pane && pane.scrollHeight > pane.clientHeight ? pane : document.scrollingElement).scrollBy(0, y); }, scroll);
      await tab.waitForTimeout(600);
    }
    await tab.screenshot({ path: file });
    console.log("captured", path.basename(file));
  } finally {
    await context.close();
  }
}

const fontCss = (www) => ["quicksand-bold", "nunito-extrabold", "nunito-bold"].map((f) =>
  `@font-face{font-family:"${f}";src:url("file://${path.join(www, "..", "assets", "fonts", f + ".woff2")}")}`).join("");

function frame(www, shot, images) {
  const phone = (src, cls = "") => `<div class="phone ${cls}"><img src="file://${src}"></div>`;
  const phones = images.length === 1 ? phone(images[0]) : `<div class="duo">${images.map((s, i) => phone(s, "p" + i)).join("")}</div>`;
  return `<!doctype html><html><head><style>${fontCss(www)}
  *{box-sizing:border-box;margin:0}
  body{width:1080px;height:1920px;overflow:hidden;background:linear-gradient(170deg,#f7efe6 0%,#f3e4dc 55%,#ecd6d6 100%);font-family:"nunito-bold",sans-serif;color:#4a2e3b;position:relative}
  .dots{position:absolute;inset:0;background-image:radial-gradient(#e3c9c6 2px,transparent 2.5px);background-size:46px 46px;opacity:.45}
  .head{position:absolute;top:120px;left:80px;right:80px;text-align:center}
  h1{font-family:"quicksand-bold","nunito-extrabold",sans-serif;font-size:80px;line-height:1.08;letter-spacing:-1px;text-wrap:balance}
  p{margin-top:26px;font-size:40px;color:#8a5a6c}
  .phone{position:absolute;left:50%;top:470px;width:740px;transform:translateX(-50%);border-radius:64px;padding:18px;background:#fffaf6;box-shadow:0 30px 70px rgba(110,60,70,.25),0 0 0 3px #ead7cf}
  .phone img{display:block;width:100%;border-radius:48px}
  .duo .phone{width:520px;top:520px;padding:14px;border-radius:52px}
  .duo .phone img{border-radius:40px}
  .duo .p0{left:31%;transform:translateX(-50%) rotate(-4deg)}
  .duo .p1{left:69%;top:640px;transform:translateX(-50%) rotate(4deg);z-index:2}
  </style></head><body><div class="dots"></div><div class="head"><h1>${shot.title}</h1><p>${shot.sub}</p></div>${phones}</body></html>`;
}

function feature(www) {
  const mascot = path.join(www, "..", "assets", "icon-foreground.png");
  return `<!doctype html><html><head><style>${fontCss(www)}
  *{margin:0;box-sizing:border-box}
  body{width:1024px;height:500px;overflow:hidden;background:linear-gradient(120deg,#f7efe6,#efd9d6);font-family:"nunito-bold",sans-serif;color:#4a2e3b;display:flex;align-items:center;padding:0 70px;position:relative}
  .dots{position:absolute;inset:0;background-image:radial-gradient(#e3c9c6 2px,transparent 2.5px);background-size:40px 40px;opacity:.45}
  .m{width:380px;height:380px;flex:none;position:relative;border-radius:50%;background:#fffaf6;box-shadow:0 20px 50px rgba(110,60,70,.2);display:flex;align-items:center;justify-content:center}
  .m img{width:118%;height:118%;object-fit:contain}
  .t{margin-left:60px;position:relative}
  h1{font-family:"quicksand-bold",sans-serif;font-size:92px;letter-spacing:-1px}
  p{font-size:38px;margin-top:10px;color:#8a5a6c;line-height:1.25}
  </style></head><body><div class="dots"></div><div class="m"><img src="file://${mascot}"></div><div class="t"><h1>PlushLife</h1><p>A cozy habit tracker<br>for gentle days</p></div></body></html>`;
}

async function render(browser, html, file, size) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  const tmp = file.replace(/\.png$/, ".html");
  fs.writeFileSync(tmp, html);
  await page.goto("file://" + tmp);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: file });
  fs.rmSync(tmp);
  await page.close();
  console.log("made", path.basename(file));
}

async function main() {
  const www = path.resolve(process.argv[2] || "www");
  fs.mkdirSync(RAW, { recursive: true });
  const server = await serveWww();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, args: ["--allow-file-access-from-files"] });
  const failed = [];
  try {
    for (const shot of SHOTS) {
      const images = [];
      try {
        if (shot.themes) {
          for (const dark of shot.themes) {
            const file = path.join(RAW, `${shot.name}-${dark ? "dark" : "light"}.png`);
            await capture(browser, base, "?view=today", { appearance_theme: null, dark_mode: dark }, file);
            images.push(file);
          }
        } else {
          const file = path.join(RAW, `${shot.name}.png`);
          await capture(browser, base, shot.url, { appearance_theme: null, dark_mode: false }, file, shot.click, shot.hide, shot.scroll);
          images.push(file);
        }
        await render(browser, frame(www, shot, images), path.join(OUT, `${shot.name}.png`), { width: 1080, height: 1920 });
      } catch (error) {
        console.error(shot.name, error);
        failed.push(shot.name);
      }
    }
    await render(browser, feature(www), path.join(OUT, "feature-graphic.png"), { width: 1024, height: 500 });
  } finally {
    await browser.close();
    server.close();
  }
  if (failed.length) { console.error("Failed:", failed.join(", ")); process.exitCode = 1; }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
