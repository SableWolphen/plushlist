import assert from "node:assert/strict";
import fs from "node:fs";
import {
  freshGuardianState,
  saveGuardian,
  readGuardian,
  guardianKey,
  normalizeGuardianState,
} from "../src/plush-guardian-model.mjs";
const store = new Map(),
  storage = {
    getItem: (k) => store.get(k),
    setItem: (k, v) => store.set(k, v),
  };
const a = "00000000-0000-4000-8000-000000000001",
  b = "00000000-0000-4000-8000-000000000002";
const state = freshGuardianState();
state.memories = [{ text: "Private preference" }];
state.reflections = [{ text: "Private journal", photo: "private-photo" }];
assert(saveGuardian(storage, a, state));
assert.equal(readGuardian(storage, b).memories.length, 0, "One account never sees another account's saved companion state");
assert.equal(saveGuardian(storage, null, state), false);
assert.equal(saveGuardian({ setItem: () => { throw Error("quota"); } }, a, state), false, "A full phone storage never crashes saving");
assert.notEqual(guardianKey(a), guardianKey(b));
assert.equal(readGuardian(null, a).prefs.automaticReminders, false, "The retired automatic reminders stay off for everyone");
assert.equal(normalizeGuardianState({prefs:{automaticReminders:"true"}}).prefs.automaticReminders, false);
assert.deepEqual(normalizeGuardianState({ home: { order: ["bad", "tasks", "tasks"], hidden: ["bad"] } }).home.hidden, []);
const notificationSource = fs.readFileSync("src/native-bridge.js","utf8");
const appSource = fs.readFileSync("src/app-source.jsx","utf8");
assert(!notificationSource.includes("options.virtualGuardian"), "No automatic Guardian reminders are scheduled");
assert(notificationSource.includes('"guardian-routine"'), "Old automatic Guardian reminders still on a phone are cleared");
assert(notificationSource.includes("if (isToday && (task.done || task.completed || task.isDone))"), "Checking today must not silence future days");
assert(appSource.includes("guardianReminderRevision"), "Settings changes must reschedule native reminders");
assert(appSource.includes("syncDailyReminders({ enabled: false })"), "Sign-out must cancel old account task reminders");
const worker = (await import("../src/worker.js")).default;
const retired = await worker.fetch(new Request("https://plushlife.example/api/plush-guardian", { method: "POST" }), { ASSETS: { fetch: () => { throw Error("should not reach assets"); } } });
assert.equal(retired.status, 410, "The old chat route answers as retired");
const page = await worker.fetch(new Request("https://plushlife.example/"), { ASSETS: { fetch: () => new Response("ok") } });
assert.equal(await page.text(), "ok", "Every other path is served from the website files");
console.log("Companion storage isolation, retired reminders, sign-out clean-up and retired chat routes passed.");

// A mounted timer must never write the previous account's session into a new account.
const { build } = await import("esbuild");
const React = (await import("react")).default;
const Renderer = (await import("react-test-renderer")).default;
const listeners = new Map();
const originalWindow = globalThis.window,
  originalDocument = globalThis.document,
  originalStorage = globalThis.localStorage,
  originalReact = globalThis.React;
const timerBuild = await build({
  entryPoints: ["src/components/focus-timer.jsx"],
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
  plugins: [
    {
      name: "mascot-test-stub",
      setup(build) {
        build.onResolve({ filter: /theme-world\.jsx$/ }, () => ({
          path: "mascot",
          namespace: "test",
        }));
        build.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents: "export const ThemeScene=()=>null;",
          loader: "js",
        }));
      },
    },
  ],
});
try {
  globalThis.React = React;
  globalThis.localStorage = storage;
  globalThis.window = {
    addEventListener: (key, fn) => listeners.set(key, fn),
    removeEventListener: (key) => listeners.delete(key),
    clearInterval,
    setInterval,
  };
  globalThis.document = {
    activeElement: null,
    addEventListener() {},
    removeEventListener() {},
  };
  const { FocusTimer } = await import(
    "data:text/javascript;base64," +
      Buffer.from(timerBuild.outputFiles[0].text).toString("base64")
  );
  let tree;
  Renderer.act(() => {
    tree = Renderer.create(React.createElement(FocusTimer, { userId: a }));
  });
  Renderer.act(() =>
    listeners.get("plushlife:start-focus-timer")({
      detail: { taskLabel: "Private account A task", minutes: 2 },
    }),
  );
  const focusA = `plushlife:account:${a}:focus-resume:v1`,
    focusB = `plushlife:account:${b}:focus-resume:v1`;
  assert(storage.getItem(focusA).includes("Private account A task"));
  Renderer.act(() =>
    tree.update(React.createElement(FocusTimer, { userId: b })),
  );
  assert.equal(storage.getItem(focusB), undefined);
  Renderer.act(() => tree.unmount());
  console.log("Focus session account-switch isolation passed.");
} finally {
  globalThis.window = originalWindow;
  globalThis.document = originalDocument;
  globalThis.localStorage = originalStorage;
  globalThis.React = originalReact;
}
