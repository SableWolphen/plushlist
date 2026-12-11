// Every world stays readable in light and dark: text and accents on the
// background and cards, and button text on the accent color.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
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
console.log("Every world is readable in light and dark, including button text.");
