// Baby Mode refresh (December 2026): softer nursery colors, Quicksand lettering
// and the lullaby scenery, with the original nursery plush, voices and features kept.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";

const require = createRequire(import.meta.url);
const { worlds } = require("../assets/plush-theme-copy.js");
const atmosphereBuild = buildSync({ entryPoints: ["src/theme-atmosphere.js"], bundle: true, write: false, format: "esm" });
const { THEME_ATMOSPHERES, DARK_THEME_PALETTES } = await import("data:text/javascript;base64," + Buffer.from(atmosphereBuild.outputFiles[0].text).toString("base64"));
const app = fs.readFileSync("src/app-source.jsx", "utf8");
const nursery = fs.readFileSync("assets/nursery-theme.js", "utf8");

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

readable(worlds.baby, "#FFFFFF", "Baby Mode day");
readable(worlds["baby-night"], worlds["baby-night"].onAccent, "Baby Mode night");
readable(DARK_THEME_PALETTES["baby-night"], DARK_THEME_PALETTES["baby-night"].onAccent, "Baby Mode night (dark palette)");
readable(DARK_THEME_PALETTES.baby, DARK_THEME_PALETTES.baby.onAccent, "Baby Mode (dark palette)");
assert.equal(worlds.baby.background, "#FFF7F3", "Baby Mode uses the refreshed day colors");
assert.equal(worlds["baby-night"].background, "#1E1C36", "Baby Mode uses the refreshed night colors");
assert.equal(worlds.baby.asset, "signature-nursery", "The nursery plush stays the same");
assert.equal(worlds["baby-night"].asset, "signature-nursery", "The nursery plush stays the same at night");

const babyPalette = app.match(/const babyPalette = \{([\s\S]*?)\};/)[1];
const color = key => babyPalette.match(new RegExp(`${key}: "(#[0-9A-F]{6})`, "i"))[1];
for (const bg of ["background", "surface", "surface2"]) {
  for (const text of ["ink", "muted", "accent"]) {
    assert.ok(contrast(color(text), color(bg)) >= 4.5, `Baby palette: ${text} must be readable on ${bg}`);
  }
}
assert.match(app, /fontFamily: babyMode \? "'Quicksand'/, "Baby Mode lettering is Quicksand");
assert.ok(!app.includes("Comic Sans"), "Comic Sans is retired");

// Selected tabs and buttons in the nursery stay readable in both modes.
assert.ok(contrast("#7a3a66", "#f6d6e4") >= 4.5 && nursery.includes("color:#7a3a66"), "Day selected state is readable");
assert.ok(contrast("#1e1c36", "#e9a3c5") >= 4.5 && nursery.includes("#e9a3c5) !important;\n      color:#1e1c36"), "Night selected state is readable");
assert.ok(contrast("#5a3a5c", "#fff7f3") >= 4.5 && contrast("#fff3fa", "#1e1c36") >= 4.5, "Nursery text is readable");

for (const world of ["baby", "baby-night"]) {
  const scene = THEME_ATMOSPHERES[world].scene;
  const svg = fs.readFileSync(`assets/worlds/${scene}.svg`, "utf8");
  assert.match(svg, /^<svg[^>]*viewBox="0 0 640 240"/, `${world} scenery keeps the banner shape`);
  assert.ok(!/url\(|href|<script/i.test(svg), `${world} scenery is self-contained`);
}
console.log("Baby Mode refresh keeps the nursery readable in day and night.");
