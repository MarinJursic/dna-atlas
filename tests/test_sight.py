"""The example is a projection within a published block, with two forward axes."""
import json
import sys
import unittest
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
from sight import project_links


class SightTest(unittest.TestCase):
    def test_reverse_clip_with_gap(self):
        # Synthetic integer coordinates, independent of the empirical example.
        lines = ["chain 1 chr1 99 + 10 24 test 100 - 20 33 7", "5 2 1", "7"]
        block = {"acc": "test", "chain": 7, "strand": "-", "aSize": 100}
        self.assertEqual(project_links(lines, block, [13, 20]),
                         [([13,15],[75,77]), ([17,20],[71,74])])

    def test_empirical_example(self):
        def read(name):
            return json.loads((root / "data" / (name + ".json")).read_text())
        s = read("sight")
        block, = (b for b in read("transfer")["blocks"] if b["id"] == s["block"])
        q, = (q for q in read("predictions") if q["id"] == block["id"])
        self.assertEqual((q["pool"], q["learned"], block["strand"]), (5, block["id"], "-"))
        gene = read("sight-annotation")["inclusive"]
        self.assertEqual(s["human"], [int(gene["begin"])-1, int(gene["end"])])
        for site, span in [(s["human"], block["h"]), (s["bonoboEnvelope"], block["a"])]:
            self.assertLessEqual(span[0], site[0])
            self.assertLessEqual(site[1], span[1])
        self.assertEqual((s["alignedBases"], s["linkCount"]), (21047,25))
        self.assertLess(s["alignedBases"], s["human"][1]-s["human"][0])
