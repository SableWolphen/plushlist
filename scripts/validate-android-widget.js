#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const layoutPath = path.join(ROOT, "android/app/src/main/res/layout/plushlife_widget.xml");
const infoPath = path.join(ROOT, "android/app/src/main/res/xml/plushlife_widget_info.xml");
const manifestPath = path.join(ROOT, "android/app/src/main/AndroidManifest.xml");
const providerPath = path.join(ROOT, "android/app/src/main/java/com/PlushLife/PlushLifeWidgetProvider.java");
const bridgePath = path.join(ROOT, "android/app/src/main/java/com/PlushLife/WidgetBridgePlugin.java");

const failures = [];
for (const required of [layoutPath, infoPath, manifestPath, providerPath, bridgePath]) {
  if (!fs.existsSync(required)) failures.push(`Missing Android widget file: ${path.relative(ROOT, required)}`);
}

function read(file) {
  return fs.readFileSync(file, "utf8");
}

function stripXmlComments(source) {
  let output = "";
  let cursor = 0;
  while (cursor < source.length) {
    const start = source.indexOf("<!--", cursor);
    if (start === -1) {
      output += source.slice(cursor);
      break;
    }
    output += source.slice(cursor, start);
    const end = source.indexOf("-->", start + 4);
    if (end === -1) throw new Error("Widget layout contains an unterminated XML comment.");
    output += " ".repeat(end + 3 - start);
    cursor = end + 3;
  }
  return output;
}

if (fs.existsSync(layoutPath)) {
  const layout = read(layoutPath);
  let layoutWithoutComments = layout;
  try { layoutWithoutComments = stripXmlComments(layout); }
  catch (error) { failures.push(error.message); }
  const tags = [...layoutWithoutComments.matchAll(/<\/?([A-Za-z0-9_.]+)(?:\s|>|\/)/g)].map((match) => match[1]);
  const allowed = new Set([
    "LinearLayout", "RelativeLayout", "FrameLayout", "GridLayout", "TextView", "Button",
    "ImageView", "ImageButton", "ProgressBar", "Chronometer", "AnalogClock", "ViewFlipper",
    "ListView", "GridView", "StackView", "AdapterViewFlipper",
  ]);
  const unsupported = [...new Set(tags.filter((tag) => !allowed.has(tag) && !tag.startsWith("android.widget.")))];
  if (unsupported.length) failures.push(`Unsupported RemoteViews widget tags: ${unsupported.join(", ")}`);
  if (!layout.includes('android:id="@+id/widget_root"')) failures.push("Widget root id is missing.");
  for (const requiredId of ["widget_task_row_0", "widget_task_check_0", "widget_task_label_0", "widget_refresh", "widget_hint", "widget_progress_footer", "widget_today_card", "widget_week_card"]) {
    if (!layout.includes(`android:id="@+id/${requiredId}"`)) failures.push(`Interactive widget layout is missing ${requiredId}.`);
  }
}

if (fs.existsSync(infoPath)) {
  const info = read(infoPath);
  if (!info.includes('android:initialLayout="@layout/plushlife_widget"')) failures.push("Widget initialLayout is incorrect.");
  if (!info.includes('android:previewLayout="@layout/plushlife_widget"')) failures.push("Samsung-compatible widget previewLayout is missing.");
  if (!info.includes('android:widgetCategory="home_screen"')) failures.push("Widget is not registered for the home screen.");
}

if (fs.existsSync(manifestPath)) {
  const manifest = read(manifestPath);
  if (!manifest.includes('android:name=".PlushLifeWidgetProvider"')) failures.push("Widget provider receiver is missing from AndroidManifest.xml.");
  if (!manifest.includes("android.appwidget.action.APPWIDGET_UPDATE")) failures.push("APPWIDGET_UPDATE intent filter is missing.");
  if (!manifest.includes("android.intent.action.MY_PACKAGE_REPLACED")) failures.push("Widget will not refresh after app updates.");
}

if (fs.existsSync(providerPath)) {
  const provider = read(providerPath);
  for (const theme of ["mint", "peach", "strawberry", "cloud", "garden", "ocean", "autumn", "snow", "lemonade"]) {
    const resource = path.join(ROOT, `android/app/src/main/res/drawable/plushlife_widget_${theme}.xml`);
    if (!fs.existsSync(resource) || !provider.includes(`R.drawable.plushlife_widget_${theme}`)) failures.push(`Widget is missing the ${theme} world treatment.`);
  }
  for (const requiredId of ["widget_root", "widget_day_type", "widget_progress", "widget_weekly_progress"]) {
    if (!provider.includes(`R.id.${requiredId}`)) failures.push(`Widget provider no longer references ${requiredId}.`);
  }
  for (const lifecycle of ["onEnabled", "onUpdate", "onAppWidgetOptionsChanged", "onRestored"]) {
    if (!provider.includes(`${lifecycle}(`)) failures.push(`Widget provider is missing ${lifecycle}.`);
  }
  if (!provider.includes("refreshAll(context)")) failures.push("Widget provider does not refresh all widget instances.");
  if (!provider.includes("ACTION_TOGGLE_TASK") || provider.includes("getBroadcast") || provider.includes("WidgetActionQueue.enqueue")) failures.push("Widget must ignore legacy launcher toggles; no new tap may enqueue a check.");
  for (const target of ["TASK_ROW_IDS[i]", "TASK_CHECK_IDS[i]", "TASK_LABEL_IDS[i]", "R.id.widget_root", "R.id.widget_refresh"]) {
    if (!provider.includes(`setOnClickPendingIntent(${target}, pending)`)) failures.push(`Widget ${target} must open Today.`);
  }
  if (!provider.includes('Uri.parse("plushlife://shortcut/today")')) failures.push("Widget must open the app’s Today route with no task payload.");
  if (!provider.includes("anyOpenTask")) failures.push("Widget all-done state is no longer guarded by open-task detection.");
}

if (fs.existsSync(bridgePath)) {
  const bridge = read(bridgePath);
  for (const marker of [
    "MainActivity.stripTaskActionExtras",
    "peekWidgetAction",
    "acknowledgeWidgetAction",
    "WidgetActionQueue.LOCK",
    "WidgetActionQueue.acknowledge",
    "requestHomeWidget",
    "updateWidget",
  ]) {
    if (!bridge.includes(marker)) failures.push(`Widget bridge integration marker is missing: ${marker}`);
  }
}

if (failures.length) {
  console.error("Android widget validation failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log("Android widget validation passed.");
