import test from "node:test";
import assert from "node:assert/strict";
import {
  domainAt,
  overlaps,
  ribbonPath,
  scale,
  tickValues,
} from "../src/geometry.js";

test("half-open endpoints and independent track scales", () => {
  assert.equal(overlaps([0, 5], [5, 10]), false);
  assert.equal(overlaps([0, 6], [5, 10]), true);
  assert.equal(scale(25, [20, 40], [100, 300]), 150);
  assert.equal(scale(105, [100, 120], [100, 300]), 150);
});
test("linked zoom retains magnification at boundaries", () => {
  assert.deepEqual(domainAt([10, 110], 2, 10), [10, 60]);
  assert.deepEqual(domainAt([10, 110], 4, 108), [85, 110]);
  assert.deepEqual(domainAt([10, 110], 1, 100), [10, 110]);
  assert.deepEqual(
    tickValues([40000000, 56000000], 4),
    [40000000, 45000000, 50000000, 55000000],
  );
});
test("reverse ribbons connect opposing forward-coordinate endpoints", () => {
  assert.match(ribbonPath([10, 50], [100, 125], 0, 80, "-"), /125,80 H100 /);
  assert.match(ribbonPath([10, 50], [100, 125], 0, 80, "+"), /100,80 H125 /);
});

test("ungapped positions use inclusive display addresses on both strands", async () => {
  const { strandPosition } = await import("../src/strands.js");
  const starts = [10, 30],
    width = 5;
  assert.deepEqual(strandPosition(starts, width, true, -1), [11, 35]);
  assert.deepEqual(strandPosition(starts, width, true, 4), [15, 31]);
  assert.deepEqual(strandPosition(starts, width, false, 9), [15, 35]);
});
