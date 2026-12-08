"""Small exact numerical oracles and contracts on the published transfer results."""
import itertools
import json
import sys
import unittest
from pathlib import Path

import numpy as np
from scipy.special import logsumexp

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from matching import assignment, catalog, objective
from study import METHODS, groups, metrics, primary, read


class MathematicalOracles(unittest.TestCase):
    def test_forced_edges_against_enumeration(self):
        rng = np.random.default_rng(2026)
        for n in range(2, 7):
            cost = rng.integers(-4, 5, size=(n,n)).astype(float)
            for c in (cost, np.zeros_like(cost), cost + rng.normal(size=(1,n)) + rng.normal(size=(n,1))):
                perms = list(itertools.permutations(range(n)))
                loss = np.array([c[np.arange(n), list(p)].sum() for p in perms])
                order, regret = assignment(c)
                self.assertEqual(len(set(order[:,0])), n)
                self.assertAlmostEqual(c[np.arange(n), order[:,0]].sum(), loss.min())
                for i,j in itertools.product(range(n), repeat=2):
                    forced = min(v for p, v in zip(perms,loss) if p[i] == j)
                    self.assertAlmostEqual(regret[i,j], forced-loss.min())
            np.testing.assert_allclose(assignment(cost)[1], assignment(c)[1], atol=1e-10)

    def test_monge_length_decoder(self):
        rng = np.random.default_rng(79)
        for n in (5, 12, 31):
            x, y = rng.normal(size=(2,n))
            order,_ = assignment((x[:,None]-y[None,:])**2)
            np.testing.assert_array_equal(order[np.argsort(x),0], np.argsort(y))

    def test_gradient_and_group_weighting(self):
        rng = np.random.default_rng(65)
        samples = [(chrom, rng.normal(size=(n,n,5)), rng.permutation(n)) for chrom,n in ((1,4),(1,8),(2,5))]
        w = rng.normal(size=5)
        loss, grad = objective(w, samples, .01)
        losses = []
        for _, x, y in samples:
            a = -(x @ w)
            losses.append(np.mean(logsumexp(a,axis=1)-a[np.arange(len(y)),y]))
        self.assertAlmostEqual(loss,(losses[0]+losses[1])/4+losses[2]/2+.005*(w@w))
        for j in range(len(w)):
            step = 1e-5 * np.eye(len(w))[j]
            plus = objective(w+step,samples,.01)[0]
            minus = objective(w-step,samples,.01)[0]
            self.assertAlmostEqual(grad[j],(plus-minus)/2e-5,places=7)


class TransferEvidence(unittest.TestCase):
    def test_no_pair_information_in_design(self):
        rows = next(iter(groups(read("transfer")["blocks"]).values()))
        g = catalog(rows)
        shuffled = [{**r, "a": rows[(i+1)%len(rows)]["a"], "id": str(i),
                     "strand": "?", "chain": 0, "part": 0} for i,r in enumerate(rows)]
        other = catalog(list(reversed(shuffled)))
        np.testing.assert_array_equal(g.x, other.x)
        self.assertFalse(np.array_equal(g.y, other.y))

    def test_transfer_splits_predictions_and_metrics(self):
        transfer, original = read("transfer"), read("atlas")
        rows, study = read("predictions"), read("study")
        self.assertTrue(set(transfer["chromosomes"]).isdisjoint(original["train"]+original["test"]))
        by_id = {r["id"]:r for r in transfer["blocks"]}
        for row in transfer["blocks"]:
            self.assertTrue(30e6 <= row["h"][0] < row["h"][1] <= min(80e6,row["hSize"]))
            self.assertTrue(0 <= row["a"][0] < row["a"][1] <= row["aSize"])
        eligible = {r["id"] for v in groups(transfer["blocks"]).values() if len(v)>=4 for r in v}
        self.assertEqual(eligible,{r["id"] for r in rows})
        self.assertEqual(len(rows), len(eligible))
        for g in groups([{**r,"chr":r["chrom"]} for r in rows]).values():
            ids = {x["id"] for x in g}
            for key, method in (("learned","fullJoint"),("exact","exactJoint")):
                self.assertEqual(ids, {r[key] for r in g})
                for r in g:
                    self.assertEqual(r["ranks"][METHODS.index(method)]==1, r[key]==r["id"])
                    self.assertEqual(r["pool"],len(g))
                    self.assertEqual(r["chrom"],by_id[r["id"]]["chr"])
        for panel in study["panels"]:
            subset = [r for r in rows if (panel=="bonobo")==(r["species"]=="bonobo")]
            self.assertEqual(metrics(subset), study["panels"][panel]["all"])
            self.assertEqual(metrics([r for r in subset if r["ambiguous"]]),study["panels"][panel]["ambiguous"])
        self.assertEqual(primary([r for r in rows if r["species"]=="bonobo"]),study["primary"])


class ReadmeResults(unittest.TestCase):
    def test_published_comparison_and_example(self):
        readme = (ROOT / "README.md").read_text()
        study = read("study")
        for panel, label in (("bonobo", "Bonobo"), ("originalSpecies", "Chimpanzee and gorilla")):
            summary = study["panels"][panel]["all"]
            model = summary["methods"]["fullJoint"]["top1"]
            length = summary["methods"]["exactJoint"]["top1"]
            self.assertIn(f"| {label} | {summary['n']} | **{model}** | {length} |", readme)
        rows = [r for r in read("transfer")["blocks"] if r["chr"] == 10 and r["species"] == "bonobo"]
        region = sorted(rows, key=lambda r: r["h"][0])[5]
        paired = next(q for q in read("predictions") if q["id"] == region["id"])
        self.assertEqual((paired["id"], paired["learned"]), ("TB0033", "TB0034"))
