// Every world stays readable in light and dark: text and accents on the
// background and cards, and button text on the accent color.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { buildSync } from "esbuild";

const require = createRequire(import.meta.url);
const { worlds } = require("../assets/plush-theme-copy.js");
const atmosphereBuild = buildSync({ entryPoints: ["src/theme-atmosphere.js"], bundle: true, write: false, format: "esm" });
const { DARK_THEME_PALETTES } = await import("data:text/javascript;base64," + Buffer.from(atmosphereBuild.outputFiles[0].text).toString("base64"));

const luminance = hex => {
  const [r, g, b] = hex.match(/[a-f\d]{2}/gi).slice(0, 3).map(v => parseInt(v, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const readable = (palette, onAccent, label) => {
  for (const bg of ["background", "surface", "surface2"]) {
    for (const text of ["ink", "muted", "accent"]) {
      assert.ok(contrast(palette[text], palette[bg]) >= 4.5, `${label}: ${text} must be readable on ${bg}`);
    }
  }
  assert.ok(contrast(onAccent, palette.accent) >= 4.5, `${label}: button text must be readable`);
};

for (const [world, palette] of Object.entries(worlds)) {
  // Mirrors app-source: the theme's own onAccent, else dark text for the night worlds, else white.
  const lightButton = palette.onAccent || (["twilight", "baby-night"].includes(world) ? "#29223E" : "#FFFFFF");
  readable(palette, lightButton, `${world} light`);
}
for (const [world, palette] of Object.entries(DARK_THEME_PALETTES)) {
  assert.ok(palette.onAccent, `${world} dark needs its own button text color`);
  readable(palette, palette.onAccent, `${world} dark`);
}
// The default look (no theme picked) lives in app-source, in light and dark.
const appSource = readFileSync(new URL("../src/app-source.jsx", import.meta.url), "utf8");
const defaultLooks = appSource.match(/const noThemePalette = preferences\.dark_mode \? \{([\s\S]*?)\} : \{([\s\S]*?)\};/);
assert.ok(defaultLooks, "default look palettes must be found in app-source");
const colours = block => Object.fromEntries([...block.matchAll(/(\w+): "(#[0-9A-Fa-f]{6})"/g)].map(m => [m[1], m[2]]));
const [defaultDark, defaultLight] = [colours(defaultLooks[1]), colours(defaultLooks[2])];
readable(defaultLight, defaultLight.onAccent || "#FFFFFF", "default light");
readable(defaultDark, defaultDark.onAccent || "#FFFFFF", "default dark");
console.log("Every world is readable in light and dark, including button text.");

// A backdrop may be decorative, but all 16 must ship as distinct, small,
// same-origin assets. Higher contrast must be able to select plain surfaces.
const {createHash}=await import("node:crypto");
const {readdirSync}=await import("node:fs");
const artFolder=new URL("../assets/felt-backgrounds/",import.meta.url);
const files=readdirSync(artFolder).filter(name=>name.endsWith(".webp"));
assert.equal(files.length,16);
const arts=files.map(name=>readFileSync(new URL(name,artFolder)));
assert.equal(new Set(arts.map(data=>createHash("sha256").update(data).digest("hex"))).size,16);
assert.ok(arts.every(data=>data.length<=32*1024&&data.toString("ascii",8,12)==="WEBP"));
assert.ok(arts.reduce((sum,art)=>sum+art.length,0)<375*1024);
const atmosphere=readFileSync(new URL("../assets/world-backgrounds.css",import.meta.url),"utf8");
for(const file of files)assert.ok(atmosphere.includes("./felt-backgrounds/"+file));
assert.ok(atmosphere.includes("prefers-contrast:more")&&atmosphere.includes("forced-colors:active"));
