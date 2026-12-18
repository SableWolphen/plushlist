import assert from "node:assert/strict";
import fs from "node:fs";
import { companionAccountKey } from "../src/companion-account-storage.mjs";
const src = fs.readFileSync("src/components/companion-cloud-sync.jsx", "utf8");
const key = "plushlife:habit-coach:v1";
const alice = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const bob = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
assert.notEqual(companionAccountKey(key, alice), companionAccountKey(key, bob));
assert.equal(companionAccountKey(key, null), null);
assert.match(src, /habit_coach: plainObject\(storageJson\(companionAccountKey\(HABIT_STATE_KEY, userId\), \{\}\)\)/);
assert.match(src, /storageSet\(companionAccountKey\(HABIT_STATE_KEY, userId\), state\.habit_coach\)/);
assert.doesNotMatch(src, /storageJson\(HABIT_STATE_KEY, \{\}\)/);
assert.doesNotMatch(src, /storageSet\(HABIT_STATE_KEY, state\.habit_coach\)/);
console.log("Companion habit cloud sync account boundary passed.");


// Experiment fixtures are synthetic. A legacy record has no provable owner,
// so new reads don't inspect it and new writes leave it exactly as stored.
const {readGrowthExperiment,writeGrowthExperiment}=await import("../src/progress-experiment-storage.mjs");
const legacy="plushlife:gold-growth-experiment:v1";
const authKey="sb-pvitdhixycegmcovapyh-auth-token";
const memory=new Map([[legacy,"{\"syntheticUnattributed\":true}"]]);
const oldBytes=memory.get(legacy), reads=[];
const store={getItem(key){reads.push(key);return memory.get(key)??null;},setItem(key,value){memory.set(key,value);},removeItem(key){memory.delete(key);}};
const authenticate=owner=>store.setItem(authKey,JSON.stringify({access_token:"synthetic-fixture",user:{id:owner}}));
const item=label=>({status:"running",title:label,action:"small step",startedAt:1});
assert.equal(writeGrowthExperiment(store,null,item("No account")),false);
assert.equal(readGrowthExperiment(store,null),null);
authenticate(alice);
assert.equal(readGrowthExperiment(store,alice),null);
assert.equal(writeGrowthExperiment(store,alice,item("A")),true);
assert.deepEqual(readGrowthExperiment(store,alice),item("A"));
authenticate(bob);
assert.equal(readGrowthExperiment(store,bob),null);
assert.equal(writeGrowthExperiment(store,alice,item("Stale call")),false);
assert.equal(readGrowthExperiment(store,alice),null);
assert.equal(writeGrowthExperiment(store,bob,item("B")),true);
assert.deepEqual(readGrowthExperiment(store,bob),item("B"));
assert.equal(writeGrowthExperiment(store,bob,null),true);
assert.equal(readGrowthExperiment(store,bob),null);
authenticate(alice);
assert.deepEqual(readGrowthExperiment(store,alice),item("A"));
assert.equal(memory.get(legacy),oldBytes);
assert.ok(!reads.includes(legacy));
assert.equal(writeGrowthExperiment({...store,setItem(){throw Error("no storage");}},alice,item("C")),false);
assert.deepEqual(readGrowthExperiment(store,alice),item("A"));
console.log("Private experiment owner, account switch, legacy preservation and storage failure passed.");
