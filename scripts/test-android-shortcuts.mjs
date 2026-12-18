import { syncPresentation } from "../src/sync-presentation.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const xml=fs.readFileSync("android/app/src/main/res/xml/plushlife_shortcuts.xml","utf8");
const manifest=fs.readFileSync("android/app/src/main/AndroidManifest.xml","utf8");
const strings=fs.readFileSync("android/app/src/main/res/values/strings.xml","utf8");
const bridge=fs.readFileSync("src/native-bridge.js","utf8");
const app=fs.readFileSync("src/app-source.jsx","utf8");
const tasks=fs.readFileSync("src/components/tasks-panel.jsx","utf8");
const focus=fs.readFileSync("src/components/cozy-day-experience.jsx","utf8");
assert.ok(manifest.includes('android:name="android.app.shortcuts"'));
for (const [id,verb] of [["plushlife_add","add"],["plushlife_focus","focus"]]) {
  assert.ok(xml.includes('android:shortcutId="'+id+'"'));
  assert.ok(xml.includes('android:data="plushlife://shortcut/'+verb+'"'));
}
assert.ok(strings.includes('name="shortcut_add_task"'));
assert.ok(strings.includes('name="shortcut_focus"'));
assert.ok(bridge.includes('parsed.protocol !== "plushlife:" || parsed.hostname !== "shortcut"'),
  "Never allow arbitrary redirect URLs to control internal navigation");
assert.ok(bridge.includes('action !== "add" && action !== "focus" && action !== "today"'));
assert.ok(bridge.includes('Plugins.App.getLaunchUrl()'));
assert.ok(app.includes('plushlife:pending-shortcut:v1'));
assert.ok(tasks.includes('plushlife:open-quick-add'));
assert.ok(focus.includes('plushlife:focus-one-step'));
assert.ok(!manifest.includes("android.permission.READ_CONTACTS"),"Shortcuts should not demand contact access");
assert.ok(app.includes('["add","focus","today"].includes(action)'));
assert.equal(syncPresentation(false,"ready","2026-12-18T10:00:00Z").label,"Offline");
assert.equal(syncPresentation(true,"ready","broken").label,"Sync not yet confirmed");
assert.equal(syncPresentation(true,"ready","2026-12-18T10:00:00Z").label,"Synced");
assert.equal(syncPresentation(true,"error","2026-12-18T10:00:00Z").label,"Sync couldn’t finish");
assert.equal(syncPresentation(true,"syncing",null).label,"Syncing…");
console.log("Android routes are allowlisted and do not request new permissions; account sync copy distinguishes pending, offline, error and confirmed.");
