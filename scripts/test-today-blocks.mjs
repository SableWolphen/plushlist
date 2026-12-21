import assert from "node:assert/strict";
import { todayBlockList, todayRowBlock } from "../src/today-blocks.mjs";

const row = (key, time = null, done = false) => ({ key, done, sourceTask: { reminder_time: time } });

// Only anytime tasks: the empty Morning, Afternoon and Evening groups stay hidden.
const anytimeOnly = [row("a"), row("b"), row("c"), row("d"), row("e", null, true)];
assert.deepEqual(todayBlockList(anytimeOnly, "evening", false).map(g => g.id), ["anytime"]);

// A group shows again as soon as one task is planned there, with the current time first.
const mixed = [row("wash", "08:00"), ...anytimeOnly];
assert.deepEqual(todayBlockList(mixed, "evening", false).map(g => g.id), ["morning", "anytime"]);
assert.deepEqual(todayBlockList([row("read", "20:00"), ...mixed], "evening", false).map(g => g.id), ["evening", "morning", "anytime"]);

// A finished timed task keeps its group, so its Undo stays reachable.
assert.deepEqual(todayBlockList([row("lunch", "13:00", true)], "morning", false).map(g => g.id), ["afternoon"]);

// Nothing planned at all: no groups.
assert.deepEqual(todayBlockList([], "morning", false), []);

// Anytime still previews three unfinished steps, keeping Next up in view.
const preview = todayBlockList(anytimeOnly, "morning", false, [], "d").find(g => g.id === "anytime");
assert.equal(preview.rows.length, 3);
assert.ok(preview.rows.some(r => r.key === "d"));
assert.equal(preview.total, 5);
assert.equal(todayRowBlock(row("x", "17:00")), "evening");

console.log("Today groups: empty times hidden until a task is added, current time first, finished tasks kept, Anytime preview.");
