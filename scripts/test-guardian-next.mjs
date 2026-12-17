import assert from "node:assert/strict";
import fs from "node:fs";

const native = fs.readFileSync("src/native-bridge.js", "utf8");
const app = fs.readFileSync("src/app-source.jsx", "utf8");
assert(native.includes("guardian-routine") && native.includes("guardian-tomorrow") && native.includes("guardian-care"), "Old automatic Guardian reminders left on a phone are still cancelled");
assert(!native.includes("options.virtualGuardian") && !native.includes("guardianRoutineCopy"), "PlushLife no longer schedules automatic Guardian reminders");
assert(native.includes("isQuietAt(at, recipe)") && native.includes("inQuietTime(at)"), "Quiet hours apply to reminders");
assert(native.includes("options.discreet ?"), "Sensitive messages must respect discreet lock-screen mode");
assert(!app.includes("routineNudges:") && !app.includes("virtualGuardian:"), "App passes no automatic Guardian reminder settings");
for (const theme of ["mint","peach","strawberry","cloud","garden"]) {
  assert(fs.existsSync(`android/app/src/main/res/drawable/plushlife_widget_${theme}.xml`), "Missing Android widget world: " + theme);
}
const widget = fs.readFileSync("android/app/src/main/java/com/PlushLife/PlushLifeWidgetProvider.java", "utf8");
for (const theme of ["mint","peach","strawberry","cloud","garden"]) assert(widget.includes("R.drawable.plushlife_widget_" + theme));
console.log("Reminder clean-up, discreet lock-screen text and Android theme widget checks passed.");
