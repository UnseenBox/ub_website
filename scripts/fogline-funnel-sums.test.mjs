// node --test scripts/fogline-funnel-sums.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { summarise } from "./fogline-funnel-sums.mjs";

const ev = (session, name, t, props = {}) => ({ session, name, t, props, device: "mobile" });

test("cats home per mission: battles, average home, share with a cat taken", () => {
  const s = summarise([
    ev("a", "cats_home", 10, { mission: "a1m1", count: 5 }),
    ev("b", "cats_home", 12, { mission: "a1m1", count: 3 }),
    ev("b", "carrier_escape", 8, { mission: "a1m1", wave: 2, cats: 2 }),
    ev("c", "cats_home", 30, { mission: "a1m2", count: 7 }),
  ]);
  assert.deepEqual(s.cats, [
    { mission: "a1m1", battles: 2, avgHome: 4, taken: 1 },
    { mission: "a1m2", battles: 1, avgHome: 7, taken: 0 },
  ]);
});

test("intro: started, skipped, watched to the end, and the median skip second", () => {
  const s = summarise([
    ev("a", "intro_start", 1, { beat: "intro" }),
    ev("a", "intro_skip", 4, { beat: "intro", at: 3 }),
    ev("b", "intro_start", 1, { beat: "intro" }),
    ev("b", "intro_end", 29, { beat: "intro", seconds: 28 }),
    ev("c", "intro_start", 1, { beat: "intro" }),
    ev("c", "intro_skip", 9, { beat: "intro", at: 8 }),
    ev("c", "intro_start", 50, { beat: "bell" }),
  ]);
  assert.deepEqual(s.intro, { started: 3, skipped: 2, watched: 1, medianSkipAt: 5.5 });
});

test("recruits: how many visits saw each soldier join", () => {
  const s = summarise([
    ev("a", "recruit_join", 5, { id: "patches", mission: "a1m3" }),
    ev("b", "recruit_join", 5, { id: "patches", mission: "a1m3" }),
    ev("b", "recruit_join", 9, { id: "diesel", mission: "a2m4" }),
  ]);
  assert.deepEqual(s.recruits, { patches: 2, diesel: 1 });
});
