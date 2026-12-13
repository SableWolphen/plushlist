const fs = require("fs");
const path = require("path");

const checks = [];

const helpers = fs.readFileSync(path.join(__dirname, "..", "assets", "plush-helpers.js"), "utf8");
const nurseryTheme = fs.readFileSync(path.join(__dirname, "..", "assets", "nursery-theme.js"), "utf8");
const entitlements = fs.readFileSync(path.join(__dirname, "..", "assets", "entitlements.js"), "utf8");
checks.push(
  [!entitlements.includes("./assets/dark-mode.js"), "dark-mode runtime stays removed for Nursery and regular mode"],
  [helpers.includes("plushlife-nursery-appearance"), "Nursery keeps its own visual theme without requiring dark mode"],
  [helpers.includes('section[aria-label="Weekly intention"]') && helpers.includes('section[aria-label="Little jobs"]'), "Nursery styling preserves and targets the existing content structure"],
  [entitlements.includes('./assets/nursery-theme.js'), "Nursery visual polish loads with the normal app runtime"],
  [nurseryTheme.includes("padding-top:max(34px") && nurseryTheme.includes("--pl-safe-top"), "Nursery stays below Android system chrome"],
  [nurseryTheme.includes("MutationObserver"), "Nursery theme polish still follows the shared app surfaces"],
  [nurseryTheme.includes('[role=\"tablist\"]') && nurseryTheme.includes('button[aria-selected=\"true\"]'), "Nursery tabs use one consistent selected-state treatment"],
);

const failures = checks.filter(([ok]) => !ok).map(([, label]) => label);
if (failures.length) {
  console.error("Baby Mode focus checks failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log(`Baby Mode focus checks passed (${checks.length}).`);
