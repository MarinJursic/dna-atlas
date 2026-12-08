"""Listwise linear retrieval over complete, fixed chromosome-pair target catalogs."""
import json
import math
from collections import defaultdict
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
FEATURES = ["midpoint distance", "reflected midpoint distance", "order distance",
            "reflected order distance", "half-octave span distance", "neighbor span distance"]
STEPS = 300
RATE = 0.045
L2 = 0.002


def side_catalog(intervals, chrom_size):
    """Describe each interval using only the coordinates on its own assembly."""
    order = sorted(set(map(tuple, intervals)), key=lambda v: (sum(v), v))
    lengths = [math.floor(2 * math.log2(b - a)) for a, b in order]
    catalog = {}
    for i, (a, b) in enumerate(order):
        # At an edge, repeat the endpoint's own length band.
        neighbors = sorted((lengths[max(0, i-1)], lengths[min(len(order)-1, i+1)]))
        catalog[a, b] = ((a + b) / (2 * chrom_size), (i + 0.5) / len(order),
                         lengths[i], neighbors)
    return catalog


def features(source, target):
    p, order, length, neighbors = source
    q, rank, span, flank = target
    return (5 * abs(p - q), 5 * abs(p - (1 - q)), 4 * abs(order - rank),
            4 * abs(order - (1 - rank)), abs(length - span),
            (abs(neighbors[0] - flank[0]) + abs(neighbors[1] - flank[1])) / 2)


def queries(group):
    # The catalog and candidate ordering are identical for every query in this group.
    human = side_catalog((r["h"] for r in group), group[0]["hSize"])
    ape = side_catalog((r["a"] for r in group), group[0]["aSize"])
    by_interval = {tuple(r["a"]): r["id"] for r in group}
    targets = list(ape)
    for r in group:
        h = human[tuple(r["h"])]
        xs = [features(h, ape[t]) for t in targets]
        yield dict(id=r["id"], chrom=r["chr"], species=r["species"], strand=r["strand"],
                   candidates=[by_interval[t] for t in targets], x=xs,
                   exact=[abs((r["h"][1]-r["h"][0]) - (b-a)) for a,b in targets],
                   y=targets.index(tuple(r["a"])))


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def fit(train):
    weights = [0.0] * len(FEATURES)
    m, v = weights.copy(), weights.copy()
    for step in range(1, STEPS + 1):
        gradient = [0.0] * len(weights)
        for q in train:
            scores = [dot(weights, x) for x in q["x"]]
            peak = max(scores)
            probs = [math.exp(s - peak) for s in scores]
            denom = sum(probs)
            for i, x in enumerate(q["x"]):
                residual = probs[i] / denom - (i == q["y"])
                for j, feature in enumerate(x):
                    gradient[j] += residual * feature
        for j in range(len(weights)):
            g = gradient[j] / len(train) + L2 * weights[j]
            m[j] = 0.9 * m[j] + 0.1 * g
            v[j] = 0.999 * v[j] + 0.001 * g * g
            weights[j] -= RATE * (m[j] / (1 - .9**step)) / (math.sqrt(v[j] / (1 - .999**step)) + 1e-8)
    return weights


def summarize(rows):
    return dict(n=len(rows), **{f"{method}{k}": sum(q[method+"Rank"] <= k for q in rows)
                               for method in ("model", "baseline", "length", "order", "exact") for k in (1, 3)})


def run(atlas):
    groups = defaultdict(list)
    for row in atlas["blocks"]:
        groups[row["chr"], row["species"]].append(row)
    data = [q for k in sorted(groups) for q in queries(groups[k])]
    train = [q for q in data if q["chrom"] in atlas["train"]]
    test = [q for q in data if q["chrom"] in atlas["test"]]
    weights = fit(train)
    results = []
    for q in test:
        # Tie break by interval midpoint and coordinates, never a pairing identifier.
        orderings = {
            "exact": sorted(range(len(q["x"])), key=q["exact"].__getitem__),
            "model": sorted(range(len(q["x"])), key=lambda i: -dot(weights, q["x"][i])),
            "baseline": sorted(range(len(q["x"])), key=lambda i: q["x"][i][0]),
            "length": sorted(range(len(q["x"])), key=lambda i: q["x"][i][4]),
            "order": sorted(range(len(q["x"])), key=lambda i: q["x"][i][2])
        }
        seen = {key: q[key] for key in ("id", "chrom", "species", "strand")}
        for method, ordering in orderings.items():
            seen[method+"Rank"] = ordering.index(q["y"]) + 1
            seen[method+"Top"] = [q["candidates"][i] for i in ordering[:3]]
        results.append(dict(**seen, pool=len(q["candidates"])))
    per_group = []
    for chrom, species in sorted(groups):
        scoped = [r for r in results if r["chrom"] == chrom and r["species"] == species]
        if scoped:
            per_group.append(dict(chrom=chrom, species=species, **summarize(scoped)))
    return dict(features=FEATURES, weights=[round(w, 9) for w in weights], steps=STEPS,
                rate=RATE, regularization=L2, training=len(train), metric=summarize(results),
                groups=per_group, medianPool=median(q["pool"] for q in results), queries=results)


if __name__ == "__main__":
    result = run(json.loads((DATA / "atlas.json").read_text()))
    out = DATA / "results.json"
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(result, separators=(",", ":")) + "\n")
    tmp.replace(out)
    print("Training queries:", result["training"], "Held-out retrieval:", result["metric"])
    for row in result["groups"]:
        print(row)
