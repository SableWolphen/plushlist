// Ocean, Autumn, Snow Day, Galaxy and Lemonade: the December 2026 theme set.
// Each one must be a complete world (picker entry, light and dark colors,
// scenery, words) and stay readable, while the mascot art stays the original.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";

const require = createRequire(import.meta.url);
const content = require("../assets/plush-content.js");
const { worlds, forWorld } = require("../assets/plush-theme-copy.js");
const atmosphereBuild = buildSync({ entryPoints: ["src/theme-atmosphere.js"], bundle: true, write: false, format: "esm" });
const { THEME_ATMOSPHERES, DARK_THEME_PALETTES } = await import("data:text/javascript;base64," + Buffer.from(atmosphereBuild.outputFiles[0].text).toString("base64"));
const storybook = fs.readFileSync("src/components/storybook-home.jsx", "utf8");
const scenery = fs.readFileSync("assets/storybook-themes.css", "utf8");
const app = fs.readFileSync("src/app-source.jsx", "utf8");
const widget = fs.readFileSync("android/app/src/main/java/com/PlushLife/PlushLifeWidgetProvider.java", "utf8");

const NEW_WORLDS = ["ocean", "autumn", "snow", "galaxy", "lemonade"];
const luminance = hex => {
  const [r, g, b] = hex.match(/[a-f\d]{2}/gi).slice(0, 3).map(v => parseInt(v, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const readable = (palette, label) => {
  for (const bg of ["background", "surface", "surface2"]) {
    for (const text of ["ink", "muted", "accent"]) {
      assert.ok(contrast(palette[text], palette[bg]) >= 4.5, `${label}: ${text} must be readable on ${bg}`);
    }
  }
  assert.ok(palette.onAccent, `${label}: needs its own button text color`);
  assert.ok(contrast(palette.onAccent, palette.accent) >= 4.5, `${label}: button text must be readable`);
};

const ids = content.APPEARANCE_THEMES.map(theme => theme.id);
assert.equal(new Set(ids).size, ids.length, "Theme ids must be unique");
for (const legacy of ["soft", "pink", "meadow", "peach", "twilight", "strawberry", "soft-light", "garden"]) {
  assert.ok(ids.includes(legacy), `Existing theme ${legacy} must stay so saved choices still load`);
}
for (const world of NEW_WORLDS) {
  const theme = content.APPEARANCE_THEMES.find(item => item.id === world);
  assert.ok(theme, `${world} must be offered in the theme picker`);
  readable(theme, `${world} light`);
  readable(DARK_THEME_PALETTES[world], `${world} dark`);
  assert.ok(worlds[world], `${world} needs its design palette`);
  assert.equal(worlds[world].asset, "soft", `${world} must keep the original mascot art`);
  readable({ ...worlds[world], onAccent: worlds[world].onAccent || theme.onAccent }, `${world} design`);
  const atmosphere = THEME_ATMOSPHERES[world];
  assert.ok(atmosphere?.scene && atmosphere.heading && atmosphere.celebrate, `${world} needs scenery and words`);
  assert.ok(fs.existsSync(`assets/worlds/${atmosphere.scene}.svg`), `${world} scenery must ship`);
  assert.match(fs.readFileSync(`assets/worlds/${atmosphere.scene}.svg`, "utf8"), /^<svg[^>]*viewBox="0 0 640 240"/);
  assert.ok(scenery.includes(`[data-pl-world="${world}"]{--pl-world-scene:url('./worlds/${atmosphere.scene}.svg')`), `${world} scenery must be wired`);
  assert.ok(storybook.includes(`  ${world}:{tag:`), `${world} needs Today words`);
  assert.notDeepEqual(forWorld(world), forWorld("soft"), `${world} needs its own encouragement`);
}
assert.match(app, /"--pl-theme-on-accent": activeThemePalette\.onAccent \|\|/, "Button text must follow the theme's own color");
assert.match(widget, /"galaxy"\.equals\(theme\)/, "Galaxy uses the night home-screen widget");
for (const world of ["ocean", "autumn", "snow", "lemonade"]) {
  assert.ok(widget.includes(`"${world}".equals(theme) ? R.drawable.plushlife_widget_${world}`), `${world} has its own home-screen widget`);
  assert.ok(fs.existsSync(`android/app/src/main/res/drawable/plushlife_widget_${world}.xml`), `${world} widget background ships`);
  assert.ok(scenery.length && fs.readFileSync("assets/plushlife-ui.css", "utf8").includes(`#main-content.appearance-${world}:not(.dino-theme):not(.baby-mode) .pl-home-hero{`), `${world} has its own Home sky`);
}
console.log("New theme worlds (Ocean, Autumn, Snow Day, Galaxy, Lemonade) are complete and readable.");
