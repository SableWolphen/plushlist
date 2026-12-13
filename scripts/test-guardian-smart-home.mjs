import assert from "node:assert/strict";import fs from "node:fs";
const guardian=fs.readFileSync("src/components/guardian-panel.jsx","utf8") + fs.readFileSync("src/components/guardian-space-header.jsx", "utf8");
assert.match(guardian,/aria-label="Optional human Guardian"/);
assert.match(guardian,/You don't need a Guardian to use PlushLife/);
assert.match(guardian,/setGuardianArea\("support"\)/);
assert.match(guardian,/What they can see/);
assert.doesNotMatch(guardian,/className="pl-guardian-smart-brief"/);
console.log("Human Guardian entry points passed.");
