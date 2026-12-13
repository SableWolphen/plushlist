import assert from "node:assert/strict";import fs from "node:fs";
const growth=fs.readFileSync("assets/growth-loop.js","utf8");
const app=fs.readFileSync("src/app-source.jsx","utf8");
assert.match(growth,/addEventListener\("plushlife:task-completion-feedback"/);
assert.match(growth,/event\.detail\?\.completed !== true/);
assert.doesNotMatch(growth,/\/\^done\$\/i\.test\(text\)/);
assert.doesNotMatch(growth,/input\[type="checkbox"\].*recordCompletionSignal/);
console.log("Settings interaction popup regression guards passed.");
