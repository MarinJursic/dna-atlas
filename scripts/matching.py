"""Coordinate-only metric learning and exact constrained bipartite retrieval."""
from dataclasses import dataclass

import numpy as np
from scipy.optimize import linear_sum_assignment, minimize
from scipy.special import logsumexp

FEATURES = ("log span", "midpoint", "reflected midpoint", "order", "reflected order",
            "flanking spans", "flanking gaps")
MASKS = {"full": tuple(range(7)), "noContext": (0, 1, 2, 3, 4), "noLength": (1, 2, 3, 4, 6)}
PENALTIES = (0.0001, 0.001, 0.01, 0.1)


def axis(intervals, size):
    ordered = np.asarray(sorted(map(tuple, intervals), key=lambda x: (sum(x), x)), dtype=np.int64)
    midpoint = ordered.mean(axis=1)
    length = ordered[:, 1] - ordered[:, 0]
    span = np.log(length)
    i = np.arange(len(length))
    flank = np.stack((np.maximum(0, i-1), np.minimum(len(i)-1, i+1)), axis=1)
    # A missing flank repeats the endpoint, giving zero midpoint spacing there.
    spacing = np.log1p(np.abs(midpoint[flank] - midpoint[:, None]) / 100_000)
    return (ordered, length, midpoint / size, (i + .5) / len(i),
            np.sort(span[flank], axis=1), np.sort(spacing, axis=1))


def discrepancy(x, y):
    return np.abs(x[:, None] - y[None, :])


def design(human, ape):
    _, h, p, r, flank_h, gap_h = human
    _, a, q, s, flank_a, gap_a = ape
    return np.stack((np.log1p(discrepancy(np.log(h), np.log(a)) / .01),
                     5 * discrepancy(p, q), 5 * discrepancy(p, 1-q),
                     4 * discrepancy(r, s), 4 * discrepancy(r, 1-s),
                     discrepancy(flank_h, flank_a).mean(axis=-1),
                     discrepancy(gap_h, gap_a).mean(axis=-1)), axis=-1)


@dataclass
class Catalog:
    chrom: int
    species: str
    x: np.ndarray
    y: np.ndarray
    human: tuple
    ape: tuple
    rows: list
    targets: list


def catalog(records):
    head = records[0]
    human = axis([r["h"] for r in records], head["hSize"])
    ape = axis([r["a"] for r in records], head["aSize"])
    x = design(human, ape)
    by_h = {tuple(r["h"]): r for r in records}
    by_a = {tuple(r["a"]): r for r in records}
    if len(by_h) != len(records) or len(by_a) != len(records):
        raise ValueError("A one-to-one catalog requires distinct endpoints")
    rows = [by_h[tuple(h)] for h in human[0]]
    targets = [by_a[tuple(a)] for a in ape[0]]
    index = {tuple(a): j for j, a in enumerate(ape[0])}
    return Catalog(head["chr"], head["species"], x, np.array([index[tuple(r["a"])] for r in rows]),
                   human, ape, rows, targets)


def objective(w, groups, penalty):
    """Average NLL by human chromosome, then species, then query."""
    counts = {}
    for chrom, _, _ in groups:
        counts[chrom] = counts.get(chrom, 0) + 1
    loss = .5 * penalty * (w @ w)
    grad = penalty * w
    for chrom, x, y in groups:
        logits = -(x @ w)
        normalizer = logsumexp(logits, axis=1)
        ix = np.arange(len(y))
        weight = 1 / (len(counts) * counts[chrom])
        loss += weight * np.mean(normalizer - logits[ix, y])
        p = np.exp(logits - normalizer[:, None])
        grad += weight * (x[ix, y] - np.einsum("ij,ijk->ik", p, x)).mean(axis=0)
    return loss, grad


def fit(groups, dim, penalty):
    result = minimize(objective, np.zeros(dim), args=(groups, penalty), jac=True,
                      method="L-BFGS-B", bounds=[(0, None)] * dim,
                      options={"ftol": 1e-13, "gtol": 1e-8, "maxiter": 1000})
    if not result.success:
        raise RuntimeError(result.message)
    return result.x


def train(groups, mask):
    samples = [(g.chrom, g.x[:, :, mask], g.y) for g in groups]
    chroms = sorted({g.chrom for g in groups})
    validation = []
    for penalty in PENALTIES:
        losses = []
        for chrom in chroms:
            w = fit([s for s in samples if s[0] != chrom], len(mask), penalty)
            losses.append(objective(w, [s for s in samples if s[0] == chrom], 0)[0])
        validation.append(dict(penalty=penalty, meanNLL=float(np.mean(losses)), foldNLL=losses))
    best = min(validation, key=lambda row: row["meanNLL"])
    w = fit(samples, len(mask), best["penalty"])
    return dict(features=[FEATURES[i] for i in mask], weights=w.tolist(), penalty=best["penalty"],
                folds=chroms, validation=validation, trainingNLL=objective(w, samples, 0)[0])


def assignment(cost):
    """Return one optimum and all forced-edge excess costs in the original coordinates."""
    n = len(cost)
    rows, partner = linear_sum_assignment(cost)
    residual = cost[:, partner] - cost[rows, partner][:, None]
    dist = residual.copy()
    for k in range(n):
        dist = np.minimum(dist, dist[:, k, None] + dist[None, k, :])
    excess = residual + dist.T
    tolerance = 1e-9 * max(1, np.max(np.abs(cost)))
    if np.min(excess) < -tolerance:
        raise ArithmeticError("Negative alternating cycle in an optimal assignment")
    regret = np.empty_like(excess)
    regret[:, partner] = np.maximum(0., excess)
    # Optimal assigned partner gets precedence among zero-regret alternatives.
    # Different paths around the same cycle can differ by a few floating-point ulps.
    # Compare costs at a fixed 1e-9 resolution, retaining the unrounded diagnostic.
    ranking_cost = np.round(regret, 9)
    ordering = np.array([np.lexsort((np.arange(n), np.arange(n) != partner[i], ranking_cost[i]))
                         for i in range(n)])
    return ordering, regret


def local(cost):
    return np.argsort(cost, axis=1, kind="stable")
