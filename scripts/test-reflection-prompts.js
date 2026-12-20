const assert = require("node:assert/strict");
const bank = require("../src/reflection-prompt-bank.json");
assert.equal(bank.daily.length,320);
assert.equal(bank.weekly.length,104);
const prompts=[...bank.daily,...bank.weekly].map(text=>text.trim().toLowerCase());
assert.equal(new Set(prompts).size,424);
assert.ok(prompts.every(text=>text.length>12 && text.length<125));
const vm = require("node:vm");
const { buildSync } = require("esbuild");
const sandbox={module:{exports:{}}};
vm.runInNewContext(buildSync({entryPoints:["src/reflection-prompts.mjs"],bundle:true,format:"cjs",write:false}).outputFiles[0].text,sandbox);
const select=sandbox.module.exports.reflectionPrompts;
const stamp=offset=>new Date(Date.UTC(2026,11,21+offset,12)).toISOString().slice(0,10);
for(const [kind,list] of Object.entries(bank)) {
  const step=kind==="weekly"?7:1;
  const cycle=list.map((_,i)=>select(kind,stamp(i*step))[0]);
  assert.equal(new Set(cycle).size,list.length);
  assert.equal(select(kind,stamp(list.length*step))[0],cycle[0]);
  assert.ok(cycle.every(value=>list.includes(value)));
}
assert.equal(select("weekly",stamp(0))[0],select("weekly",stamp(6))[0]);
