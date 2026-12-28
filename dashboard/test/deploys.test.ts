import assert from "node:assert/strict";
import { test } from "node:test";
import { timesOf } from "../src/deploys.ts";

test("sorts deploy times into steps, with the slow ones in the last", () => {
  assert.deepEqual(timesOf([2, 61, 4, 9.9, 300, 10], 5, 3), { deploys: 6, median: 9.95, withinMinute: 4 / 6, step: 5, bins: [2, 1, 1, 2] });
});
