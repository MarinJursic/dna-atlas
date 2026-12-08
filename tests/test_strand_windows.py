"""Coordinate fixtures are synthetic and never appear in the atlas."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from strand_windows import extract


class StrandWindows(unittest.TestCase):
    def test_selects_an_ungapped_link_in_both_orientations(self):
        for strand, envelope, expected in [("+", [200, 219], 209), ("-", [781, 800], 788)]:
            block = dict(chain=1, chr=4, acc="test", aSize=1000, strand=strand,
                         id="example", h=[100, 122], a=envelope)
            lines = [f"chain 0 chr4 1000 + 100 122 test 1000 {strand} 200 219 1",
                     "4 8 5", "10"]
            # The centre lies inside a human-side gap. Start at the next link.
            self.assertEqual(extract(lines, [block], width=3), {"example": [112, expected]})

    def test_every_held_out_query_has_a_window_inside_both_intervals(self):
        def read(name):
            return json.loads((ROOT / "data" / (name + ".json")).read_text())
        data = read("strand-windows")
        queries = {q["id"] for q in read("predictions")}
        self.assertEqual(set(data["starts"]), queries)
        for block in read("transfer")["blocks"]:
            if block["id"] not in queries:
                continue
            for key, start in zip(("h", "a"), data["starts"][block["id"]]):
                self.assertLessEqual(block[key][0], start)
                self.assertLessEqual(start + data["width"], block[key][1])
