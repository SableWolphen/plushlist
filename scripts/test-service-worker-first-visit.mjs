import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync("index.html", "utf8");
const webUpdate = html.split('// Retire workers')[0];
assert.match(webUpdate, /verifiedBuild/);
assert.match(webUpdate, /live\.gitSha !== readBuild\) showUpdateNotice/);
assert.doesNotMatch(webUpdate, /controllerchange[^\n]+reload/);
assert.equal((webUpdate.match(/window\.location\.reload\(\)/g) || []).length,1);
assert.match(webUpdate,/reload\.addEventListener\("click"[\s\S]+if \(didReload\)/);
assert.match(webUpdate,/Finish and save any open edits/);
const sw = fs.readFileSync("service-worker.js","utf8");
assert.match(sw,/versions\.slice\(1\)/);
assert.match(sw,/if \(versionedAsset\) \{[\s\S]+caches\.match\(event\.request\)/);
assert.match(sw,/\.catch\(\(\) => currentAsset\(event\.request\)/);
assert.match(sw,/networkFirst\(event\);/);
const sync = fs.readFileSync("scripts/sync-www.js", "utf8");
assert.ok(sync.includes('"This view didn’t open."'));
console.log("Web release: never auto-reload; verified build notice, cached old chunks, and local failed-panel fallback.");

// Behavioral proof of worker activation and two exact request paths. No live
// user state, network access or Cloudflare actions are involved.
const vm = await import("node:vm");
const handlers = {};
const deleted = [];
const filePath = "/plushlist/assets/chunks/old-panel-ABCDEFG2.js";
const cache = { match: async () => undefined, put: async () => {} };
const testOrigin = "https://example.invalid";
const context = {
  URL, Response,
  self: {
    location: { origin: testOrigin },
    registration: { scope: testOrigin + "/plushlist/" },
    clients: { claim: async () => {} },
    addEventListener: (type, handler) => { handlers[type] = handler; },
  },
  caches: {
    keys: async () => ["plushlife-v9", "plushlife-v86", "plushlife-v87", "separate-app"],
    delete: async (key) => { deleted.push(key); },
    open: async () => cache,
    match: async (request) => {
      if (new URL(request.url).pathname === filePath) return new Response("cached exact historical chunk");
      if (request.url.endsWith("app.bundle.js")) return new Response("wrong historical stable entry");
    },
  },
  fetch: async () => { throw new Error("Offline"); },
};
vm.runInNewContext(sw, context);
let work;
handlers.activate({waitUntil: task => { work = task; }});
await work;
assert.deepEqual(deleted, ["plushlife-v9"]);
const simulatedScript = async (pathname) => {
  let response;
  handlers.fetch({
    request: { url: testOrigin + pathname, method:"GET", destination:"script" },
    respondWith: promise => { response = promise; },
  });
  return response;
};
assert.equal(await (await simulatedScript(filePath)).text(), "cached exact historical chunk");
assert.equal((await simulatedScript("/plushlist/assets/app.bundle.js")).type, "error", "Stable entry never falls back to a different version");
console.log("Release simulation: activation retains exactly one previous cache; only old hashed chunks can be restored from it.");
