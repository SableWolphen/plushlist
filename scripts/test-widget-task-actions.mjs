// Only PlushLife's own widget can complete tasks, and a widget tap acts on the
// exact task it showed. Source checks for the Android side, plus the real
// row-matching method compiled and run when a Java compiler is available.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const manifest = read("android/app/src/main/AndroidManifest.xml");
const provider = read("android/app/src/main/java/com/PlushLife/PlushLifeWidgetProvider.java");
const activity = read("android/app/src/main/java/com/PlushLife/MainActivity.java");
const plugin = read("android/app/src/main/java/com/PlushLife/WidgetBridgePlugin.java");
const app = read("src/app-source.jsx");

// The receiver is not reachable by other apps.
const receiver = manifest.match(/<receiver[\s\S]*?android:name="\.PlushLifeWidgetProvider"[\s\S]*?>/)?.[0] || "";
assert.match(receiver, /android:exported="false"/, "the widget receiver is not exported");
// Every PendingIntent the widget hands to the launcher names its component.
for (const match of provider.matchAll(/Intent (\w+) = new Intent\(([^)]*)\)/g)) {
  assert.match(match[2], /context, (PlushLifeWidgetProvider|MainActivity)\.class/, `${match[1]} is an explicit intent`);
}
// The app's own refresh broadcasts are explicit too, so they still arrive.
const broadcasts = [...plugin.matchAll(/sendBroadcast\(new Intent\(([^;]*?)\)\s*\.setAction/g)];
assert.ok(broadcasts.length >= 2);
for (const match of broadcasts) assert.equal(match[1].trim(), "getContext(), PlushLifeWidgetProvider.class");
// A tap toggles the row whose stored key equals the tapped key, never a guess.
assert.match(provider, /rowForTaskKey\(prefs, intent\.getStringExtra\("plushlifeTaskKey"\)/);
// Launch intents from other apps cannot carry task actions.
assert.match(activity, /stripTaskActionExtras\(getIntent\(\)\);/);
assert.match(activity, /protected void onNewIntent\(Intent intent\) \{\s*stripTaskActionExtras\(intent\);/);
assert.doesNotMatch(activity, /hasExtra\("plushlifeTask/);
assert.doesNotMatch(plugin, /getIntent\(\)\.getStringExtra\("plushlifeTask/, "the bridge reads only the widget's own queue");
// Matching in the web layers is by exact key; no label or substring matching.
assert.doesNotMatch(plugin, /indexOf\(wanted\)|wanted\.indexOf\(text\)|labelMatch/);
assert.match(plugin, /if\(taskKey\(r,c\)===wantedKey\)return/);
assert.match(app, /const exists = rows\.some\(row => row\.key === result\.taskKey\);/);

// Run the real rowForTaskKey method against a stand-in for SharedPreferences.
const method = provider.match(/    static int rowForTaskKey\([\s\S]*?\n    \}\n/)?.[0];
assert.ok(method, "rowForTaskKey method found");
const javac = spawnSync("javac", ["-version"], { stdio: "ignore" });
if (javac.error || javac.status !== 0) {
  console.log("Java compiler not available: skipped running rowForTaskKey (source checks passed).");
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "plushlife-widget-"));
  fs.writeFileSync(path.join(dir, "SharedPreferences.java"), "public interface SharedPreferences { String getString(String key, String fallback); }\n");
  fs.writeFileSync(path.join(dir, "RowMatch.java"), `import java.util.HashMap;
public class RowMatch {
    private static final int[] TASK_ROW_IDS = {0, 0, 0};
${method}
    public static void main(String[] args) {
        HashMap<String, String> values = new HashMap<>();
        values.put("task0Key", "walk"); values.put("task1Key", "water"); values.put("task2Key", "Walk the dog");
        SharedPreferences prefs = (key, fallback) -> values.getOrDefault(key, fallback);
        System.out.println(String.join(",",
            String.valueOf(rowForTaskKey(prefs, "walk", 0)),
            String.valueOf(rowForTaskKey(prefs, "water", 0)),
            String.valueOf(rowForTaskKey(prefs, "WALK", 0)),
            String.valueOf(rowForTaskKey(prefs, "wal", 0)),
            String.valueOf(rowForTaskKey(prefs, "", 1)),
            String.valueOf(rowForTaskKey(prefs, null, 1)),
            String.valueOf(rowForTaskKey(prefs, "Walk the dog", 7))));
    }
}
`);
  const compiled = spawnSync("javac", ["-d", dir, path.join(dir, "SharedPreferences.java"), path.join(dir, "RowMatch.java")], { encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stderr);
  const run = spawnSync("java", ["-cp", dir, "RowMatch"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.trim(), "0,1,-1,-1,-1,-1,2", "exact key only: no case-folding, no partial match, no empty key");
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("Widget task action checks passed: non-exported receiver, explicit intents, exact task keys, no launch-intent actions.");
