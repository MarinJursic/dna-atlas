"""Synthetic parsing fixtures and empirical contracts are deliberately separate."""
import json
import sys
import unittest
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from prepare import chain_runs, forward_interval
from evaluate import DATA, dot, queries, summarize


class SyntheticCoordinates(unittest.TestCase):
    def test_strands_preserve_width_and_ends(self):
        self.assertEqual(forward_interval(0, 100, 1000, "-"), (900, 1000))
        self.assertEqual(forward_interval(900, 1000, 1000, "-"), (0, 100))
        self.assertEqual(forward_interval(12, 73, 1000, "+"), (12, 73))

    def test_chain_gap_threshold_and_negative_axis(self):
        # Invented sizes exercise one small internal gap and one exact threshold.
        lines = ["chain 123 chr7 90000000 + 30000000 30310010 AX 1000000 - 20 300070 7",
                 "50000 10 50", "50000 10000 0", "200000"]
        r1, r2 = chain_runs(lines, {"AX": (7, "6", 1000000)})
        self.assertEqual(r1["h"], [30000000, 30100010])
        self.assertEqual(r2["h"], [30110010, 30310010])
        self.assertEqual(r1["a"], [899930, 999980])
        self.assertEqual(r2["a"], [699930, 899930])
        self.assertEqual((r1["part"], r2["part"]), (1, 2))

    def test_wrong_homolog_is_excluded(self):
        lines = ["chain 12 chr7 90000000 + 30000000 30200000 AX 1000000 + 50000 250000 9","200000"]
        self.assertEqual(list(chain_runs(lines, {"AX": (8, "7", 1000000)})), [])


class EmpiricalPanel(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.atlas = json.loads((DATA / "atlas.json").read_text())
        cls.results = json.loads((DATA / "results.json").read_text())
        cls.groups = defaultdict(list)
        for row in cls.atlas["blocks"]:
            cls.groups[row["chr"], row["species"]].append(row)

    def test_coordinate_ranges_and_disjoint_assemblies(self):
        train = set(self.atlas["train"])
        holdout = set(self.atlas["test"])
        self.assertTrue(train.isdisjoint(holdout))
        rows = self.atlas["blocks"]
        self.assertEqual(len(rows), len({r["id"] for r in rows}))
        self.assertTrue({r["acc"] for r in rows if r["chr"] in train}.isdisjoint(
                        {r["acc"] for r in rows if r["chr"] in holdout}))
        for r in rows:
            self.assertTrue(30e6 <= r["h"][0] < r["h"][1] <= 80e6 <= r["hSize"])
            self.assertTrue(0 <= r["a"][0] < r["a"][1] <= r["aSize"])
            self.assertIn(r["strand"], ('+','-'))

    def test_catalog_is_fixed_and_features_are_label_blind(self):
        for rows in self.groups.values():
            original = list(queries(rows))
            relabeled = list(queries([{**r, "id": "renamed-"+r["id"], "strand": "?",
                                       "chain": 0, "part": 0, "score": -200} for r in rows]))
            self.assertEqual([q["x"] for q in original], [q["x"] for q in relabeled])
            for q in original:
                self.assertEqual(set(q["candidates"]), {r["id"] for r in rows})
                self.assertEqual(q["candidates"], original[0]["candidates"])
                self.assertEqual(q["candidates"][q["y"]], q["id"])

    def test_replay_rankings_and_support(self):
        results = self.results
        by_id = {q["id"]: q for q in results["queries"]}
        self.assertEqual(summarize(list(by_id.values())), results["metric"])
        for (chrom, _), group in self.groups.items():
            if chrom not in self.atlas["test"]:
                self.assertTrue({r["id"] for r in group}.isdisjoint(by_id))
                continue
            for q in queries(group):
                row = by_id[q["id"]]
                predicted = sorted(range(len(group)), key=lambda i:-dot(q["x"][i],results["weights"]))
                base = sorted(range(len(group)), key=lambda i:q["x"][i][0])
                for name, order in (("model", predicted), ("baseline", base)):
                    self.assertEqual(row[name+"Top"], [q["candidates"][i] for i in order[:3]])
                    self.assertEqual(row[name+"Rank"], 1 + order.index(q["y"]))
        self.assertEqual(results["metric"]["n"] + results["training"], len(self.atlas["blocks"]))

if __name__ == "__main__":
    unittest.main()
