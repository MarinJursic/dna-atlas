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
  assert.deepEqual(
    strandPosition([10, 30, 50, 70], width, [false, true, true, false], 1),
    [12, 34, 54, 72],
  );
});

test("comparison rows share the human reading direction and retain ambiguity", async () => {
  const { alignedReferences, compareBases, complement } = await import(
    "../src/reference.js"
  );
  // Synthetic calls exercise orientation independently of the empirical catalog.
  const forward = ["GACTA", "TACTC"];
  assert.deepEqual(alignedReferences(forward, false), forward);
  assert.deepEqual(alignedReferences(forward, true), ["GACTA", "GAGTA"]);
  assert.equal(compareBases("A", "G"), "Different bases");
  assert.equal(compareBases("G", "G"), "Same base");
  assert.equal(compareBases("N", "N"), "Unresolved base");
  for (const letter of "ACGTRYSWKMBDHVN")
    assert.equal(complement(complement(letter)), letter);
});

test("every display row is bound to the frozen window and empirical calls", async () => {
  const { readFile } = await import("node:fs/promises");
  const { createHash } = await import("node:crypto");
  const data = (name) =>
    readFile(new URL("../data/" + name + ".json", import.meta.url));
  const [windowBytes, referenceBytes] = await Promise.all([
    data("strand-windows"),
    data("strand-references"),
  ]);
  const digest = (b) => createHash("sha256").update(b).digest("hex");
  const windows = JSON.parse(windowBytes),
    refs = JSON.parse(referenceBytes);
  assert.equal(refs.windowSHA256, digest(windowBytes));
  assert.equal(
    digest(referenceBytes),
    "58bba09f85d9a637f1b6a60cfc610c4e4e0b2eb872bb0c3fe25f7442f66509ac",
  );
  assert.deepEqual(
    Object.keys(refs.rows).sort(),
    Object.keys(windows.starts).sort(),
  );
  for (const pair of Object.values(refs.rows)) {
    assert.equal(pair.length, 2);
    for (const row of pair) assert.match(row, /^[ACGT]{121}$/);
  }
});

test("each multi-species pairing preserves the same reference columns in either order", async () => {
  const { readFile } = await import("node:fs/promises");
  const { strandCatalog } = await import("../src/species.js");
  const { alignedReferences } = await import("../src/reference.js");
  const catalogs = await Promise.all(
    ["species-windows", "vertebrate-windows"].map(async (name) =>
      JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url))),
    ),
  );
  const panel = strandCatalog({ starts: {} }, {}, {}, ...catalogs);
  assert.equal(panel.length, 204);
  assert.equal(new Set(panel.map((b) => b.id)).size, panel.length);
  for (const locus of catalogs.flatMap((catalog) => catalog.loci)) {
    for (const b of panel.filter((b) => b.locus === (locus.id ?? locus.name))) {
      const rows = [locus.rows[b.left], locus.rows[b.species]];
      const order = rows.map(
        (r) => alignedReferences(["", r.bases], r.strand === -1)[1],
      );
      const aligned = alignedReferences(b.bases, b.strand === "-");
      const identity = (letters) =>
        [...letters[0]].map((v, i) => v === letters[1][i]);
      assert.deepEqual(
        identity(aligned),
        rows[0].strand < 0 ? identity(order).reverse() : identity(order),
      );
      assert.equal(b.source, null);
      assert.equal(b.bases[0].length, 121);
      assert.deepEqual(
        b.starts,
        rows.map((r) => r.start),
      );
    }
  }
});

test("gap columns keep their place without inventing forward or reverse genomic coordinates", async () => {
  const { readFile } = await import("node:fs/promises");
  const { alignmentPositions, alignmentStatus } = await import("../src/alignment-strip.js");
  const { gapExample } = JSON.parse(
    await readFile(new URL("../data/vertebrate-windows.json", import.meta.url)),
  );
  const { strandNames } = await import("../src/species.js");
  assert.deepEqual(Object.keys(gapExample.rows).sort(), Object.keys(strandNames).sort());
  for (const row of Object.values(gapExample.rows)) assert.equal(row.aligned.length, 41);
  const { human, frog } = gapExample.rows;
  const h = alignmentPositions(human.aligned, human.start, false);
  const f = alignmentPositions(frog.aligned, frog.start, true);
  assert.equal(h.length, 41);
  const column = h.indexOf(31801792);
  assert.deepEqual(f.slice(column - 1, column + 2), [31297939, null, 31297938]);
  assert.equal(h.filter((position) => position === null).length, 2);
  assert.equal(alignmentStatus([human.aligned[column], frog.aligned[column]]), "Alignment gap");
  assert.equal(alignmentStatus(["C", "T"]), "Different bases");
  assert.equal(alignmentStatus(["N", "C"]), "Unresolved base");
  assert.deepEqual(alignmentPositions("N-A", 12, false), [13, null, 14]);
});
