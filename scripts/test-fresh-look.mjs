// The fresh look: one stylesheet, loaded last, that carries each theme's scene,
// plush and colours onto every page without fixed colours of its own.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const html = read("index.html");
const css = read("assets/plushlife-fresh.css");

// Loaded once, after every other stylesheet, in both copies of the page.
const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]);
// The cozy mockup layer (plushlife-mockup.css) is the only stylesheet after it.
assert.equal(links.at(-2), "./assets/plushlife-fresh.css", "the fresh look loads just before the mockup layer");
assert.equal(links.at(-1), "./assets/plushlife-mockup.css", "the cozy mockup layer loads last");
assert.equal(links.filter((href) => href.endsWith("plushlife-fresh.css")).length, 1);
if (fs.existsSync(new URL("../www/index.html", import.meta.url))) {
  // The build joins the page's stylesheets into one file in the same order (sync-www.js).
  const built = read("www/index.html");
  const joined = built.match(/href="\.\/assets\/(app-styles\.[0-9a-f]+\.css)"/);
  assert.ok(built.includes("plushlife-fresh.css") || joined, "www copy links the fresh look (run npm run web:sync)");
  if (joined) {
    const bundle = read("www/assets/" + joined[1]);
    assert.ok(bundle.includes(".pl3-row-next") && bundle.includes("pl-calm-shell"), "the joined stylesheet carries the fresh and mockup layers");
  }
}

// Every theme that has a scene shows that same scene in the page headers and on Today.
const themes = read("assets/storybook-themes.css");
const scenes = [...themes.matchAll(/\[data-pl-world="([a-z-]+)"\]\{--pl-world-scene:url\('\.\/worlds\/([a-z-]+)\.svg'\)/g)];
assert.ok(scenes.length >= 16, "theme scenes were found");
for (const [, world, file] of scenes) {
  assert.ok(fs.existsSync(new URL(`../assets/worlds/${file}.svg`, import.meta.url)), `${file}.svg exists`);
  const rule = `[data-pl-world="${world}"] .pl-workspace-heading::before,`;
  assert.ok(css.includes(rule), `${world} headers show its scene`);
  assert.ok(css.includes(`url('./worlds/${file}.svg')`), `${world} uses ${file}.svg`);
}

// Colours come from the theme. Only black and white shadow or fallback values are fixed.
const hexes = [...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((match) => match[0].toLowerCase());
const allowed = new Set(["#fff", "#000", "#0000001f", "#00000038", "#00000026", "#00000059"]);
assert.deepEqual(hexes.filter((hex) => !allowed.has(hex)), [], "no fixed theme colours in the fresh look");
assert.ok(css.includes("var(--pl-theme-accent)") && css.includes("var(--pl-theme-on-accent,#fff)"));

// Well-formed: balanced braces, no pseudo-elements inside :is(), and nothing hidden or moved.
assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, "braces balance");
assert.ok(!/:is\([^)]*::/.test(css), "pseudo-elements stay outside :is()");
assert.ok(!/display:none/.test(css.replace(/\.pl-storybook-sky\{display:none!important\}/, "")), "only the old sky image is hidden");
assert.ok(!/position:fixed/.test(css), "no new fixed layers");

// Checked tasks, chosen chips and the current page stay readable on the accent colour.
for (const part of ['.pl-storybook-check[aria-pressed="true"]', '.pl3-energy-options button[aria-pressed="true"]', '.pl-app-nav-btn[aria-current="page"]']) {
  const at = css.indexOf(part);
  assert.ok(at > -1, `${part} is styled`);
  const rule = css.slice(at, css.indexOf("}", at));
  assert.ok(rule.includes("background:var(--pl-theme-accent)") && rule.includes("color:var(--pl-theme-on-accent,#fff)"), `${part} pairs the accent with its readable text colour`);
}
assert.ok(css.includes('[data-pl-dark="true"] .pl-workspace-heading::before{opacity:.45}'), "dark themes dim the header scene");

// The plush in the header is decorative and uses the original mascot.
const pageScene = read("src/components/page-scene.jsx");
assert.match(pageScene, /aria-hidden="true"/);
assert.match(pageScene, /<LazyThemeScene decorative focus \/>/);
assert.match(pageScene, /import\("\.\/theme-world\.jsx"\)/);
assert.match(read("src/components/care-panel.jsx"), /<h1>Your safe space<\/h1>\s*<p className="pl-mockup-care-subtitle">What do you need right now\?<\/p>\s*<PageScene \/>\s*<\/header>/);
assert.match(read("src/components/progress-panel.jsx"), /<PageScene \/><\/header>/);

// New colour pairs stay readable in every world, light and dark (color-mix in srgb, as the CSS does).
const require = createRequire(import.meta.url);
const { worlds } = require("../assets/plush-theme-copy.js");
const atmosphereBuild = buildSync({ entryPoints: ["src/theme-atmosphere.js"], bundle: true, write: false, format: "esm" });
const { DARK_THEME_PALETTES } = await import("data:text/javascript;base64," + Buffer.from(atmosphereBuild.outputFiles[0].text).toString("base64"));
const rgb = (hex) => hex.match(/[a-f\d]{2}/gi).slice(0, 3).map((v) => parseInt(v, 16));
const hex = (values) => "#" + values.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, share, b) => hex(rgb(a).map((v, i) => v * share + rgb(b)[i] * (1 - share)));
const luminance = (color) => rgb(color).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// In light mode the second accent comes from whichever look is picked, so try every one.
const content = fs.readFileSync(new URL("../assets/plush-content.js", import.meta.url), "utf8");
const secondAccents = [...new Set([...content.matchAll(/accent2: *"(#[0-9A-Fa-f]{6})"/g)].map((match) => match[1]))];
assert.ok(secondAccents.length >= 10, "second accent colours were found");
const check = (palette, onAccent, dark, label) => {
  for (const accent2 of dark ? [palette.accent2 || palette.accent] : [palette.accent, ...secondAccents]) {
    checkPairs({ ...palette, accent2 }, onAccent, dark, `${label} with ${accent2}`);
  }
};
const checkPairs = (palette, onAccent, dark, label) => {
  const band = mix(palette.accent2, 0.22, palette.surface2);
  const soft = mix(palette.accent, dark ? 0.16 : 0.1, palette.surface);
  const pairs = {
    "header title": [palette.ink, band],
    "header text": [palette.ink, band],
    "soft pills and checkboxes": [palette.ink, soft],
    "first feeling tile": [palette.ink, mix(palette.accent, 0.12, palette.surface)],
    "second feeling tile": [palette.ink, mix(palette.accent2, 0.2, palette.surface)],
    "tab labels": [palette.muted, mix(palette.surface2, 0.85, palette.surface)],
    "Next step label on its white card": [palette.muted, palette.surface],
    "Next step task on its white card": [palette.ink, palette.surface],
    "Plan time label on the page": [palette.muted, palette.background || palette.surface2],
  };
  // The Next up glow fades out from the corner; text that reaches the glow's edge still reads.
  if (!dark) pairs["Next up text at the glow's edge"] = [onAccent, mix(palette.accent2, 0.12, palette.accent)];
  for (const [part, [text, background]] of Object.entries(pairs)) {
    assert.ok(contrast(text, background) >= 4.5, `${label}: ${part} must be readable (${contrast(text, background).toFixed(2)})`);
  }
};
for (const [world, palette] of Object.entries(worlds)) {
  check(palette, palette.onAccent || (["twilight", "baby-night"].includes(world) ? "#29223E" : "#FFFFFF"), false, `${world} light`);
}
for (const [world, palette] of Object.entries(DARK_THEME_PALETTES)) check(palette, palette.onAccent, true, `${world} dark`);

// The floating phone bottom bar must fit inside the nav lane (80px plus the system button bar),
// so its tabs stay above Android's own buttons and no empty band shows.
{
  const phone = css.slice(css.indexOf("@media(max-width:600px)"));
  const floating = phone.split("\n").find((line) => line.includes(".pl-app-bottom-nav{left:10px"));
  assert.ok(floating, "phone bottom bar rule exists");
  assert.ok(floating.includes("bottom:calc(8px + var(--pl-safe-bottom"), "phone bottom bar sits above the system buttons");
  assert.ok(floating.includes("max-height:64px"), "phone bottom bar fits inside the 80px nav lane");
  // One column per tab: four for most people, five when Guardian is a tab, so no empty slot shows.
  assert.ok(css.includes(".pl-app-bottom-nav{grid-template-columns:repeat(var(--pl-nav-count,4),minmax(0,1fr))"), "bottom bar has one column per tab");
  assert.ok(!/\.pl-app-bottom-nav\{[^}]*repeat\(5,/.test(css), "bottom bar never keeps an empty fifth slot");
  const appSource = read("src/app-source.jsx");
  assert.ok(appSource.includes('style={{ "--pl-nav-count": MAIN_DESTINATIONS.length }}'), "the bar tells the page how many tabs it has");
}

console.log("fresh look tests passed");
