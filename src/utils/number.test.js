import assert from "node:assert/strict";
import test from "node:test";
import { evaluateSetRow, parseReps, parseWeight } from "./number.js";

test("parseWeight accepts 0, decimals, and comma decimals; rejects empty and >2 decimals", () => {
  assert.equal(parseWeight("0"), 0);
  assert.equal(parseWeight(0), 0);
  assert.equal(parseWeight("10,5"), 10.5);
  assert.equal(parseWeight("10.25"), 10.25);
  assert.equal(parseWeight("10,75"), 10.75);
  assert.equal(parseWeight(""), null);
  assert.equal(parseWeight("   "), null);
  assert.equal(parseWeight("10.125"), null);
  assert.equal(parseWeight("-5"), null);
  assert.equal(parseWeight("abc"), null);
});

test("parseReps accepts whole integers >= 0; rejects decimals and invalid text", () => {
  assert.equal(parseReps("0"), 0);
  assert.equal(parseReps("1"), 1);
  assert.equal(parseReps("12"), 12);
  assert.equal(parseReps("1.5"), null);
  assert.equal(parseReps("1,5"), null);
  assert.equal(parseReps(""), null);
  assert.equal(parseReps("-1"), null);
});

test("evaluateSetRow handles empty, bodyweight 0, comma decimals, invalid reps, and incomplete rows", () => {
  // Empty row
  assert.deepEqual(evaluateSetRow({ weight: "", reps: "" }), {
    status: "empty",
    weight: null,
    reps: null,
  });

  // Bodyweight set: typed "0" weight MUST count (never treated as falsy)
  assert.deepEqual(evaluateSetRow({ weight: "0", reps: "15" }), {
    status: "complete",
    weight: 0,
    reps: 15,
  });
  assert.deepEqual(evaluateSetRow({ weight: 0, reps: 10 }), {
    status: "complete",
    weight: 0,
    reps: 10,
  });

  // Comma decimal weight
  assert.deepEqual(evaluateSetRow({ weight: "10,5", reps: "8" }), {
    status: "complete",
    weight: 10.5,
    reps: 8,
  });

  // Empty weight with reps -> incomplete
  assert.deepEqual(evaluateSetRow({ weight: "", reps: "10" }), {
    status: "incomplete",
    weight: null,
    reps: null,
  });

  // Weight without reps -> incomplete
  assert.deepEqual(evaluateSetRow({ weight: "60", reps: "" }), {
    status: "incomplete",
    weight: null,
    reps: null,
  });

  // Reps 0 -> incomplete (must be >= 1)
  assert.deepEqual(evaluateSetRow({ weight: "60", reps: "0" }), {
    status: "incomplete",
    weight: null,
    reps: null,
  });

  // Reps 1.5 -> incomplete (must be whole integer)
  assert.deepEqual(evaluateSetRow({ weight: "60", reps: "1.5" }), {
    status: "incomplete",
    weight: null,
    reps: null,
  });

  // Too many decimals -> incomplete
  assert.deepEqual(evaluateSetRow({ weight: "10.125", reps: "8" }), {
    status: "incomplete",
    weight: null,
    reps: null,
  });
});
