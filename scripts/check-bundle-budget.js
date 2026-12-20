const { startupFailures } = require("./startup-budget.cjs");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const ASSETS = path.join(ROOT, "www", "assets");
const ENTRY = path.join(ASSETS, "app.bundle.js");
const CHUNKS = path.join(ASSETS, "chunks");

// Keep enough headroom for normal PlushLife UI growth without turning every
// visual polish pass into a release blocker. This is a guardrail, not a hard
// product limit: 640KB still catches meaningful startup regressions while
// avoiding false alarms from small feature/theme changes.
const MAX_ENTRY_BYTES = 640 * 1024;
// Keep the normal lazy-panel ceiling at 60 KB. The expanded human Guardian
// dashboard has a narrow, explicitly approved 65 KB allowance.
const MAX_LAZY_CHUNK_BYTES = 60 * 1024;
const MAX_GUARDIAN_CHUNK_BYTES = 65 * 1024;
const chunkBudget = name => /^guardian-panel-[\w-]+\.js$/.test(name) ? MAX_GUARDIAN_CHUNK_BYTES : MAX_LAZY_CHUNK_BYTES;

function size(file) {
  return fs.statSync(file).size;
}

function kb(bytes) {
  return `${Math.round((bytes / 1024) * 10) / 10} KB`;
}

if (!fs.existsSync(ENTRY)) {
  console.error("Bundle budget check needs www/assets/app.bundle.js. Run npm run web:sync first.");
  process.exit(1);
}

const entryBytes = size(ENTRY);
const chunks = fs.existsSync(CHUNKS)
  ? fs.readdirSync(CHUNKS).filter((name) => name.endsWith(".js")).map((name) => ({ name, bytes: size(path.join(CHUNKS, name)) }))
  : [];
const largest = chunks.sort((a, b) => b.bytes - a.bytes)[0] || { name: "none", bytes: 0 };

const {startup} = JSON.parse(fs.readFileSync(path.join(ROOT, "www", "build-info.json"), "utf8"));
const failures = startupFailures(startup);
if (entryBytes > MAX_ENTRY_BYTES) failures.push(`critical app entry ${kb(entryBytes)} exceeds ${kb(MAX_ENTRY_BYTES)}`);
for (const chunk of chunks) {
  const limit = chunkBudget(chunk.name);
  if (chunk.bytes > limit) failures.push(`lazy chunk ${chunk.name} is ${kb(chunk.bytes)}, above ${kb(limit)}`);
}

if (failures.length) {
  console.error("Performance budget failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log(`Performance budget passed: entry ${kb(entryBytes)} / ${kb(MAX_ENTRY_BYTES)}, largest lazy chunk ${kb(largest.bytes)} / ${kb(chunkBudget(largest.name))}.`);
console.log("Startup: " + startup.javascript.count + " JavaScript files / " + kb(startup.javascript.bytes) + ", " + startup.stylesheet.count + " stylesheets / " + kb(startup.stylesheet.bytes) + " (raw).");
