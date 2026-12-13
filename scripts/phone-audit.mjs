#!/usr/bin/env node
// Phone-size and accessibility audit for pull requests.
//
// Uses the same pretend account as the screen tour (nothing reaches the real
// database) and opens every main page on a small phone, an everyday phone and
// a large phone, in light and dark. On each screen it looks for things a
// person would notice: the page sliding sideways, something hanging off the
// edge, cut-off words, buttons too small to tap, text too faint to read,
// buttons with no name for screen readers, and content hidden under the
// bottom bar. On the everyday phone it then presses every button on each page
// once, in a fresh copy of the page, and reports any button that crashes the
// app or throws an error.
//
// Usage (CI installs Playwright without saving it to package.json):
//   node scripts/phone-audit.mjs www phone-audit

import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { fixtures, session, serveWww, answerSupabase, keepRealtimeLocal, SUPABASE_HOST, STORAGE_KEY } from "./screen-tour.mjs";

const WWW = path.resolve(process.argv[2] || "www");
const OUT = path.resolve(process.argv[3] || "phone-audit");

const PHONES = [
  { name: "small", viewport: { width: 360, height: 640 } },
  { name: "everyday", viewport: { width: 390, height: 844 } },
  { name: "large", viewport: { width: 430, height: 932 } },
];
const LOOKS = [
  { name: "light", prefs: { appearance_theme: null, dark_mode: false } },
  { name: "dark", prefs: { appearance_theme: null, dark_mode: true } },
];
const PAGES = [
  { name: "today", url: "?view=today" },
  { name: "plan", url: "?view=week" },
  { name: "plan-list", url: "?view=tasks" },
  { name: "care", url: "?view=care" },
  { name: "progress", url: "?view=progress" },
  { name: "guardian", url: "?view=guardian" },
  { name: "settings", url: "?view=today", click: ["Open settings", "Settings"] },
];
// Never pressed during the button sweep, even though every answer is pretend.
const SKIP_BUTTON = /sign out|log out|delete|remove my|erase|reset|subscribe|buy|purchase|upgrade|restore purchase|skip to main/i;

async function openScreen(browser, base, look, phone, page) {
  const context = await browser.newContext({ viewport: phone.viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block", locale: "en-US" });
  const data = fixtures(look.prefs);
  await context.addInitScript(([key, value]) => { try { localStorage.setItem(key, value); } catch (_error) {} }, [STORAGE_KEY, JSON.stringify(session())]);
  await context.route(`https://${SUPABASE_HOST}/**`, (route) => answerSupabase(route, data));
  await keepRealtimeLocal(context);
  const tab = await context.newPage();
  const errors = [];
  tab.on("pageerror", (error) => errors.push(`page error: ${error.message.slice(0, 200)}`));
  tab.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/websocket|realtime|Failed to load resource|net::ERR|ERR_NAME_NOT_RESOLVED|frame-ancestors/i.test(text)) return;
    errors.push(`console: ${text.slice(0, 200)}`);
  });
  await tab.goto(base + page.url, { waitUntil: "load", timeout: 45000 });
  await tab.waitForSelector('nav[aria-label="Main navigation"]', { timeout: 30000 });
  if (page.click) {
    const selector = [].concat(page.click).flatMap((label) => [`button[aria-label="${label}"]:visible`, `button:visible:text-is("${label}")`]).join(", ");
    await tab.locator(selector).first().click({ timeout: 10000 });
  }
  await tab.waitForTimeout(2000);
  return { context, tab, errors };
}

// Runs inside the page. Returns a list of { kind, where, detail }.
function inspect(dark = false) {
  const found = [];
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const describe = (el) => {
    const text = (el.getAttribute("aria-label") || el.innerText || el.textContent || el.getAttribute("alt") || "").replace(/\s+/g, " ").trim().slice(0, 50);
    const cls = typeof el.className === "string" ? el.className.split(/\s+/).filter(Boolean).slice(0, 2).join(".") : "";
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${cls ? `.${cls}` : ""}${text ? ` "${text}"` : ""}`;
  };
  const visible = (el) => {
    const folded = el.closest("details:not([open])");
    if (folded && !el.closest("summary")) return false; // inside a closed fold
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const insideSideScroller = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
    }
    return false;
  };
  const parseColor = (value) => {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const luminance = ({ r, g, b }) => {
    const ch = [r, g, b].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const blend = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
  const backgroundOf = (el) => {
    const layers = [];
    for (let p = el; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.backgroundImage && s.backgroundImage !== "none") return null; // picture or gradient: can't judge
      const c = parseColor(s.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let colour = { r: 255, g: 255, b: 255, a: 1 };
    for (const layer of layers.reverse()) colour = blend(layer, colour);
    return colour;
  };

  // Things hanging off the right or left edge.
  for (const el of document.querySelectorAll("body *")) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 2 || r.left < -2) && r.width < vw * 3 && !insideSideScroller(el) && getComputedStyle(el).position !== "fixed") {
      found.push({ kind: "off the edge", where: describe(el), detail: `${Math.round(r.left)}..${Math.round(r.right)} on a ${vw}px screen` });
    }
  }

  // Cut-off words: text boxes whose words don't fit and are hidden without "…".
  for (const el of document.querySelectorAll("body *")) {
    if (!visible(el) || !el.childNodes.length) continue;
    { const box = el.getBoundingClientRect(); if (box.width <= 2 || box.height <= 2) continue; } // screen-reader-only text
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!ownText) continue;
    const s = getComputedStyle(el);
    const hidesX = /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== "ellipsis";
    const hidesY = /(hidden|clip)/.test(s.overflowY) && s.webkitLineClamp === "none";
    if ((hidesX && el.scrollWidth > el.clientWidth + 2) || (hidesY && el.scrollHeight > el.clientHeight + 2)) {
      found.push({ kind: "cut-off text", where: describe(el), detail: `needs ${el.scrollWidth}x${el.scrollHeight}, has ${el.clientWidth}x${el.clientHeight}` });
    }
  }

  const controls = [...document.querySelectorAll('button, a[href], [role="button"], input:not([type="hidden"]), select, textarea, [role="switch"], [role="tab"], [role="checkbox"]')].filter(visible);
  for (const el of controls) {
    const r = el.getBoundingClientRect();
    const inlineLink = el.tagName === "A" && getComputedStyle(el).display === "inline";
    const native = el.tagName === "INPUT" && /checkbox|radio/.test(el.type) && el.labels?.length;
    if (!inlineLink && !native && (r.width < 32 || r.height < 32)) {
      found.push({ kind: "small tap target", where: describe(el), detail: `${Math.round(r.width)}x${Math.round(r.height)}px` });
    }
    const name = (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") && document.getElementById(el.getAttribute("aria-labelledby"))?.innerText || el.innerText || el.textContent || el.getAttribute("title") || el.value || el.labels?.[0]?.innerText || el.getAttribute("placeholder") || "").trim();
    if (!name) found.push({ kind: "no name for screen readers", where: describe(el), detail: el.outerHTML.slice(0, 120) });
  }
  for (const img of document.querySelectorAll("img")) {
    if (visible(img) && !img.hasAttribute("alt")) found.push({ kind: "picture without alt text", where: describe(img), detail: img.getAttribute("src")?.slice(0, 80) || "" });
  }

  // Faint text.
  for (const el of document.querySelectorAll("body *")) {
    if (!visible(el) || el.closest(":disabled, [aria-disabled=\"true\"]")) continue; // dimmed on purpose while unavailable
    const ownText = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    if (ownText.length < 2 || !/[A-Za-z0-9]/.test(ownText)) continue;
    const s = getComputedStyle(el);
    const fg = parseColor(s.color);
    const bg = backgroundOf(el);
    if (!fg || !bg) continue;
    const text = blend({ ...fg, a: fg.a * Number(s.opacity || 1) }, bg);
    const [a, b] = [luminance(text), luminance(bg)];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.6 && Number(s.fontWeight) >= 700);
    const needed = large ? 3 : 4.5;
    if (ratio < needed - 0.05) found.push({ kind: "faint text", where: describe(el), detail: `contrast ${ratio.toFixed(2)} (needs ${needed}) ${s.color} on rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})` });
  }

  // The same words twice in a row, like "Remind me at Remind me at".
  for (const el of document.querySelectorAll("label, button, [role=button], h1, h2, h3, p")) {
    if (!visible(el)) continue;
    const t = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    const m = t.match(/^(.{6,40}?) \1\b/);
    if (m) found.push({ kind: "repeated words", where: describe(el), detail: t.slice(0, 80) });
  }

  // Content that can never scroll out from under the bottom bar.
  const nav = document.querySelector('nav[aria-label="Main navigation"]');
  if (nav && visible(nav)) {
    const navTop = nav.getBoundingClientRect().top;
    // Scroll the page and every inner scroll area to the very end, as a person would.
    const scrollers = [document.scrollingElement, ...[...document.querySelectorAll("body *")].filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1)];
    const before = scrollers.map((el) => el.scrollTop);
    for (const el of scrollers) el.scrollTop = el.scrollHeight;
    const last = controls.filter((el) => !nav.contains(el) && getComputedStyle(el).position !== "fixed" && !el.closest('[style*="position: fixed"]')).map((el) => ({ el, box: el.getBoundingClientRect() })).sort((x, y) => y.box.bottom - x.box.bottom)[0];
    if (last && last.box.bottom > navTop + 1 && last.box.top < vh) found.push({ kind: "hidden under bottom bar", where: describe(last.el), detail: `ends at ${Math.round(last.box.bottom)}px, bar starts at ${Math.round(navTop)}px` });
    scrollers.forEach((el, i) => { el.scrollTop = before[i]; });
  }

  // A page mascot must not sit on top of its page title or subtitle.
  for (const scene of document.querySelectorAll(".pl-page-scene")) {
    const art = scene.getBoundingClientRect();
    if (!art.width || !art.height) continue;
    const heading = scene.parentElement;
    for (const text of heading ? heading.querySelectorAll("h1, h2, p") : []) {
      if (scene.contains(text)) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      for (const line of range.getClientRects()) {
        const overlap = Math.min(line.right, art.right) - Math.max(line.left, art.left);
        const tall = Math.min(line.bottom, art.bottom) - Math.max(line.top, art.top);
        if (overlap > 4 && tall > 4) { found.push({ kind: "mascot covers words", where: describe(text), detail: `${Math.round(overlap)}px of text under the page mascot` }); break; }
      }
    }
  }

  // Words should keep some room from the edge of the card or box they sit in.
  {
    const control = "button, a, input, select, textarea, label, summary, [role=tab]";
    const isBox = (el) => {
      if (el.matches("nav, nav *, [role=dialog], input, select, textarea")) return false;
      if (el.matches(control)) { const r = el.getBoundingClientRect(); if (r.width < 120 || r.height < 60) return false; }
      const s = getComputedStyle(el);
      if (parseFloat(s.borderTopLeftRadius) < 8) return false;
      const bg = parseColor(s.backgroundColor);
      const filled = (bg && bg.a > 0.05) || (s.backgroundImage && s.backgroundImage !== "none");
      const ringed = parseFloat(s.borderLeftWidth) > 0 && s.borderLeftStyle !== "none" || (s.boxShadow && s.boxShadow !== "none");
      if (!filled && !ringed) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 120 && r.height >= 32;
    };
    const boxOf = (node) => {
      for (let p = node.parentElement; p && p !== document.body; p = p.parentElement) {
        if (isBox(p)) return p;
        if (p.matches(control + ", nav")) return null; // words inside a small control
      }
      return null;
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const tight = new Map();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || !node.parentElement || !visible(node.parentElement)) continue;
      if (node.parentElement.closest(".pl-page-scene, [aria-hidden=true], .sr-only, .visually-hidden")) continue;
      const box = boxOf(node);
      if (!box || insideSideScroller(box)) continue;
      const b = box.getBoundingClientRect();
      const bs = getComputedStyle(box);
      const inner = { left: b.left + parseFloat(bs.borderLeftWidth), right: b.right - parseFloat(bs.borderRightWidth), top: b.top + parseFloat(bs.borderTopWidth), bottom: b.bottom - parseFloat(bs.borderBottomWidth) };
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const line of range.getClientRects()) {
        if (line.width < 2 || line.bottom < 0 || line.top > vh * 6) continue;
        const side = Math.min(line.left - inner.left, inner.right - line.right);
        const end = Math.min(line.top - inner.top, inner.bottom - line.bottom);
        if (side < 16 || end < 8) {
          const prev = tight.get(box);
          const gap = Math.min(side, end + 6);
          if (!prev || gap < prev.gap) tight.set(box, { gap, side: Math.round(side), end: Math.round(end), text: node.textContent.trim().slice(0, 30) });
        }
      }
    }
    for (const field of document.querySelectorAll("input[type=text], input:not([type]), input[type=search], textarea")) {
      if (!visible(field)) continue;
      const fs = getComputedStyle(field);
      const r = field.getBoundingClientRect();
      if (r.width < 120) continue;
      const room = parseFloat(fs.paddingLeft) + parseFloat(fs.borderLeftWidth);
      if (room < 12) found.push({ kind: "words near box edge", where: describe(field).slice(0, 90), detail: `typing starts ${Math.round(room)}px from the side` });
    }
    for (const [box, t] of tight) found.push({ kind: "words near box edge", where: describe(box).slice(0, 90), detail: `"${t.text}" sits ${t.side}px from the side, ${t.end}px from top or bottom` });
  }

  // In dark mode, bright patches of background that don't belong (like a white band behind the bottom bar).
  if (dark) {
    const spots = [];
    for (const y of [vh - 3, vh - 40, vh - 90, Math.round(vh / 2), 3]) for (const x of [3, Math.round(vw / 2), vw - 3]) spots.push([x, y]);
    for (const [x, y] of spots) {
      const el = document.elementFromPoint(x, y);
      if (!el || el.closest('nav[aria-label="Main navigation"], [role="dialog"], [role="status"], [role="alert"]')) continue;
      if (el.closest("button, a, input, img, svg, canvas")) continue;
      const bg = backgroundOf(el);
      if (bg && luminance(bg) > 0.45) {
        const chain = [];
        for (let p = el; p && chain.length < 6; p = p.parentElement) chain.push(`${describe(p).slice(0, 60)} bg=${getComputedStyle(p).backgroundColor}`);
        found.push({ kind: "bright patch in dark mode", where: describe(el), detail: `at ${x},${y}: rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)}) :: ${chain.join(" < ")}` });
      }
    }
  }

  if ((document.scrollingElement?.scrollWidth || 0) > vw + 1) found.push({ kind: "page slides sideways", where: "page", detail: `${document.scrollingElement.scrollWidth - vw}px` });
  // Only report each element once per kind.
  const seen = new Set();
  return found.filter((f) => { const k = `${f.kind}|${f.where}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

async function sweepButtons(browser, base, look, phone, page) {
  const { context, tab } = await openScreen(browser, base, look, phone, page);
  const labels = await tab.evaluate((skip) => {
    const re = new RegExp(skip, "i");
    const nav = document.querySelector('nav[aria-label="Main navigation"]');
    // Deep links can open Tasks over Today. Only the active dialog can receive taps.
    const scope = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter(el=>el.getClientRects().length).at(-1) || document;
    return [...scope.querySelectorAll('button, [role="button"]')]
      .filter((el) => el.offsetParent !== null && !el.disabled && !(nav && nav.contains(el)))
      .map((el) => (el.getAttribute("aria-label") || el.innerText || "").replace(/\s+/g, " ").trim())
      .filter((label) => label && !re.test(label));
  }, SKIP_BUTTON.source);
  await context.close();
  const results = [];
  const unique = [...new Set(labels)].slice(0, 40);
  for (const label of unique) {
    const { context: c, tab: t, errors } = await openScreen(browser, base, look, phone, page);
    const before = errors.length;
    try {
      const dialog = t.locator('[role="dialog"][aria-modal="true"]:visible').last();
      const scope = await dialog.count() ? dialog : t;
      const target = scope.locator('button:visible, [role="button"]:visible').filter({ hasText: label }).first();
      const byName = scope.locator(`button[aria-label="${label.replace(/[\\"]/g, "\\$&")}"]:visible`).first();
      const button = (await byName.count()) ? byName : target;
      if (!(await button.count())) { await c.close(); continue; }
      await button.click({ timeout: 5000 });
      await t.waitForTimeout(1200);
      if (page.name === "plan-list" && /^close/i.test(label)) {
        await dialog.waitFor({state:"hidden",timeout:5000});
        await t.getByRole("button",{name:"Open your plush room"}).click({trial:true,timeout:5000});
      }
      if (await t.getByText("Something went a little sideways").count()) errors.push("crash screen shown");
      const overflow = await t.evaluate(() => (document.scrollingElement?.scrollWidth || 0) - document.documentElement.clientWidth);
      if (overflow > 1) errors.push(`page slides sideways by ${overflow}px after the press`);
      const after = await t.evaluate(inspect, look.name === "dark");
      for (const f of after.filter((x) => x.kind === "off the edge" || x.kind === "cut-off text")) errors.push(`${f.kind}: ${f.where} (${f.detail})`);
    } catch (error) {
      errors.push(`could not press: ${error.message.split("\n")[0].slice(0, 160)}`);
    }
    if (errors.length > before) results.push({ button: label, problems: [...new Set(errors.slice(before))] });
    await c.close();
  }
  return { pressed: unique.length, results };
}

async function main() {
  if (!fs.existsSync(path.join(WWW, "index.html"))) throw new Error(`No built app at ${WWW}; run npm run web:sync first.`);
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serveWww();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const report = { screens: [], buttons: [] };
  for (const phone of PHONES) {
    for (const look of LOOKS) {
      for (const page of PAGES) {
        const label = `${phone.name}-${look.name}/${page.name}`;
        let findings = [];
        let errors = [];
        try {
          const opened = await openScreen(browser, base, look, phone, page);
          errors = opened.errors;
          findings = await opened.tab.evaluate(inspect, look.name === "dark");
          await opened.tab.screenshot({ path: path.join(OUT, `${phone.name}-${look.name}-${page.name}.png`), fullPage: true }).catch(() => {});
          await opened.context.close();
        } catch (error) {
          errors.push(`could not open: ${error.message.split("\n")[0]}`);
        }
        report.screens.push({ screen: label, errors, findings });
      }
    }
  }
  const everyday = PHONES.find((p) => p.name === "everyday");
  for (const page of PAGES) {
    const sweep = await sweepButtons(browser, base, LOOKS[0], everyday, page);
    report.buttons.push({ page: page.name, ...sweep });
  }
  await browser.close();
  server.close();
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));

  const lines = ["# Phone-size audit", ""];
  const counts = {};
  for (const s of report.screens) for (const f of s.findings) counts[f.kind] = (counts[f.kind] || 0) + 1;
  const errorCount = report.screens.reduce((n, s) => n + s.errors.length, 0);
  lines.push(`${report.screens.length} screens. Errors: ${errorCount}. ${Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(", ") || "No layout findings."}`, "");
  for (const s of report.screens) {
    if (!s.errors.length && !s.findings.length) { lines.push(`- ✅ ${s.screen}`); continue; }
    lines.push(`- ⚠️ ${s.screen}`);
    for (const e of s.errors) lines.push(`  - error: ${e}`);
    for (const f of s.findings) lines.push(`  - ${f.kind}: ${f.where} (${f.detail})`);
  }
  lines.push("", "## Every button pressed once (everyday phone, light)", "");
  for (const b of report.buttons) {
    lines.push(`- ${b.page}: ${b.pressed} buttons pressed, ${b.results.length} with problems`);
    for (const r of b.results) lines.push(`  - "${r.button}": ${r.problems.join("; ")}`);
  }
  const summary = lines.join("\n");
  fs.writeFileSync(path.join(OUT, "summary.md"), summary + "\n");
  console.log(summary);
  const serious = errorCount + report.buttons.reduce((n, b) => n + b.results.filter((r) => r.problems.some((p) => /crash|page error|console/.test(p))).length, 0);
  if (process.env.PHONE_AUDIT_STRICT === "1" && serious) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
