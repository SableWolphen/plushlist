// The daily check-in sits over the app, so every world must give it solid
// paper and readable text. Pretend account only; nothing leaves this machine.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { answerSupabase, fixtures, keepRealtimeLocal, returningSession, serveWww, SUPABASE_HOST } from "./screen-tour.mjs";

const { APPEARANCE_THEMES } = createRequire(import.meta.url)("../assets/plush-content.js");
const modes = ["none", ...APPEARANCE_THEMES.map(theme => theme.id), "dino", "baby"];
const shots = process.argv[3];
if (shots) await fs.mkdir(shots, { recursive: true });
const server = await serveWww();
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
const problems = [];
try {
  for (const [dark, width] of [[false, 384], [true, 384], [false, 320]]) for (const theme of modes) {
    const label = `${theme}-${dark ? "dark" : "light"}-${width}`;
    const context = await browser.newContext({ viewport: { width, height: 832 }, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block" });
    try {
      await returningSession(context);
      await keepRealtimeLocal(context);
      const data = fixtures({ dark_mode: dark, appearance_theme: ["none", "dino", "baby"].includes(theme) ? null : theme,
        dino_theme: theme === "dino", nickname_style: theme === "baby" ? "baby" : null });
      await context.route("**/*", route => {
        const url = route.request().url();
        if (url.startsWith(base)) return route.continue();
        return new URL(url).hostname === SUPABASE_HOST ? answerSupabase(route, data) : route.abort();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      await page.goto(base + "?view=today");
      await page.evaluate(() => document.documentElement.style.setProperty("--safe-area-inset-top", "28px"));
      await page.getByRole("button", { name: "Daily check-in", exact: true }).click();
      const flow = page.locator(".pl-daily-flow");
      await flow.getByRole("button", { name: "Calm", exact: true }).waitFor();
      const found = await flow.evaluate(dialog => {
        const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1;
        const paint = canvas.getContext("2d", { willReadFrequently: true });
        const rgba = color => { paint.clearRect(0, 0, 1, 1); paint.fillStyle = color; paint.fillRect(0, 0, 1, 1); return [...paint.getImageData(0, 0, 1, 1).data]; };
        const light = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
        const ratio = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
        const issues = [];
        const paper = rgba(getComputedStyle(dialog).backgroundColor);
        if (paper[3] !== 255) issues.push("card is see-through: " + getComputedStyle(dialog).backgroundColor);
        const box = dialog.getBoundingClientRect();
        if (box.top < 28) issues.push("card runs under the status bar: " + box.top);
        if (box.bottom > innerHeight) issues.push("card runs off the bottom");
        for (const el of dialog.querySelectorAll("header span,h2,p,button")) {
          let behind = el, fill;
          do { fill = rgba(getComputedStyle(behind).backgroundColor); behind = behind.parentElement; } while (fill[3] !== 255 && dialog.contains(behind));
          if (fill[3] !== 255) fill = paper;
          const contrast = ratio(rgba(getComputedStyle(el).color), fill);
          if (!el.disabled && contrast < 4.5) issues.push(`${el.textContent} contrast ${contrast.toFixed(2)}`);
        }
        for (const el of dialog.querySelectorAll(".pl-daily-moods button,.pl-day-size-choices button,.pl-daily-secondary button")) {
          const text = [...el.childNodes].find(node => node.nodeType === 3);
          const range = document.createRange(); range.selectNodeContents(text);
          if (new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1) issues.push(`“${text.textContent}” breaks across lines`);
        }
        const title = getComputedStyle(dialog.querySelector("h2"));
        if (title.outlineStyle !== "none" && parseFloat(title.outlineWidth) > 0) issues.push("the heading shows a focus box");
        return issues;
      });
      if (shots) await page.screenshot({ path: `${shots}/${label}.png` });
      problems.push(...found.map(issue => `${label}: ${issue}`));
    } finally { await context.close(); }
  }
  assert.deepEqual(problems, [], problems.join("\n"));
  console.log("Daily check-in is solid and readable in every world, light and dark.");
} finally { await browser.close(); server.close(); }
