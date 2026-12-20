import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/worker.js";

const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url)));
assert.equal(config.assets.binding, "ASSETS");
assert.equal(config.assets.not_found_handling, "404-page");
assert.deepEqual(config.assets.run_worker_first, ["/api", "/api/*"]);

let fallbackCount = 0;
const env = { ASSETS: { async fetch(request) {
  fallbackCount++;
  const path = new URL(request.url).pathname;
  return new Response(path === "/robots.txt" ? "User-agent: *" : "Friendly 404", {
    status: path === "/robots.txt" ? 200 : 404,
  });
} } };
const get = (path, init) => worker.fetch(new Request("https://example.invalid" + path, init), env);
assert.equal((await get("/not-a-page")).status, 404);
assert.equal((await get("/robots.txt")).status, 200);
const unknownApi = await get("/api/not-a-feature");
assert.equal(unknownApi.status, 404);
assert.match(unknownApi.headers.get("content-type"), /application\/json/);
assert.equal((await get("/api/plush-guardian")).status, 410);
assert.equal((await get("/api/week-plan")).status, 405);
assert.equal(fallbackCount, 2, "API responses do not defer to static HTML fallbacks");

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
assert.match(read("404.html"), /name="robots" content="noindex"/);
assert.match(read("404.html"), /Back to PlushLife/);
const robots = read("robots.txt");
assert.match(robots, /^User-agent: \*$/m);
assert.doesNotMatch(robots, /^Disallow: \/$/m);
const landing = read("src/components/landing.jsx");
assert.doesNotMatch(landing, /fonts\.googleapis\.com|Baloo 2/);
assert.match(landing, /A cozy habit and routine tracker/);
assert.match(landing, /pl-landing-play[^\n]+Google Play[\s\S]*onClick=\{tryDemo\}/);
for (const font of ["nunito-regular", "nunito-bold", "nunito-extrabold", "quicksand-bold"]) {
  assert.equal(readFileSync(new URL("../assets/fonts/" + font + ".woff2", import.meta.url)).subarray(0, 4).toString(), "wOF2");
  assert.ok(read("service-worker.js").includes("fonts/" + font + ".woff2"));
}
assert.doesNotMatch(read("assets/figma-design.css") + read("assets/login-redesign.css"), /\.ttf/);
console.log("Public web: Worker dispatch and asset semantics, fallback metadata, local WOFF2 and offline cache, and clear public entry checks passed.");
