// The plush names the step you just did, in its voice, and keeps it short.
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
const out = buildSync({ entryPoints: ["src/components/companion-today.jsx"], bundle: true, write: false, format: "esm", platform: "browser", target: "es2022", loader: { ".jsx": "jsx", ".svg": "text" }, external: ["./living-plush.jsx", "./room-context.jsx", "./cozy-space.jsx"] });
globalThis.React = { createContext: () => ({}) };
const src = "const LivingPlush=()=>null, RoomContext={}, CozyComfortContext={};\n" + out.outputFiles[0].text.replace(/^import .*$/gm, "");
const { cheerLine } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
assert.equal(cheerLine("Playful", "Short walk"), "Short walk: done! High five!");
assert.equal(cheerLine(undefined, "Drink water"), "Drink water, done. That really counts!");
assert.ok(cheerLine("Nurturing", "x".repeat(200)).length < 80, "long names are trimmed");
assert.ok(cheerLine("Sleepy", "").startsWith("That step"), "a missing name still reads well");
const { cozyReminderCopy } = await import("../src/cozy-profile.js");
assert.ok(cozyReminderCopy("Gentle", "Brush teeth").body.includes("Brush teeth") && cozyReminderCopy("Gentle").title.includes("plush"), "Gentle reminders speak as the plush");
assert.equal(cozyReminderCopy("Direct", "Brush teeth").body, "Next step: Brush teeth", "Direct stays plain");
console.log("Plush voice checks passed: cheer lines and plush-voiced reminders.");
