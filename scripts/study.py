"""Fit on the development chromosomes, then score both frozen transfer panels."""
import itertools
import json
from collections import defaultdict

import numpy as np
from evaluate import queries
from matching import MASKS, assignment, catalog, local, train
from prepare import DATA, save

METHODS = ("position", "exact", "legacy", "fullLocal", "noContextLocal", "noLengthLocal",
           "exactJoint", "fullJoint", "noContextJoint", "noLengthJoint")


def read(name):
    return json.loads((DATA / (name + ".json")).read_text())


def groups(blocks):
    grouped = defaultdict(list)
    for row in blocks:
        grouped[row["chr"], row["species"]].append(row)
    return grouped


def score_group(g, models, legacy_weights):
    length_diff = np.abs(g.human[1][:, None] - g.ape[1][None, :])
    old = {q["id"]: q["x"] for q in queries(g.rows)}
    legacy = np.array([old[r["id"]] for r in g.rows]) @ legacy_weights
    order = {"position": local(g.x[:, :, 1]), "exact": local(length_diff), "legacy": local(-legacy)}
    order["exactJoint"] = assignment((length_diff / 1e6)**2)[0]
    for key, mask in MASKS.items():
        cost = g.x[:, :, mask] @ models[key]["weights"]
        order[key+"Local"] = local(cost)
        order[key+"Joint"], regret = assignment(cost)
        if key == "full":
            full_regret = regret
    results = []
    for i, record in enumerate(g.rows):
        ranks = [int(np.flatnonzero(order[k][i] == g.y[i])[0]) + 1 for k in METHODS]
        target = lambda method: g.targets[order[method][i, 0]]["id"]
        results.append(dict(id=record["id"], chrom=g.chrom, species=g.species, pool=len(g.y),
                            ambiguous=bool(np.sum(length_diff[i] <= .05 * g.human[1][i]) >= 2),
                            ranks=ranks, learned=target("fullJoint"), exact=target("exactJoint"),
                            goldRegret=round(float(full_regret[i, g.y[i]]), 7)))
    return results


def metrics(rows):
    if not rows:
        return {"n": 0, "methods": {}}
    ranks = np.array([r["ranks"] for r in rows])
    return {"n": len(rows), "methods": {k: dict(top1=int(np.sum(v == 1)), top3=int(np.sum(v <= 3)),
             mrr=round(float(np.mean(1/v)), 6)) for k, v in zip(METHODS, ranks.T)}}


def primary(rows):
    effects, wins, losses = [], 0, 0
    for chrom in sorted({r["chrom"] for r in rows}):
        scoped = [r for r in rows if r["chrom"] == chrom]
        def correct(row, method):
            return int(row["ranks"][METHODS.index(method)] == 1)
        diffs = [correct(r, "fullJoint") - correct(r, "exactJoint") for r in scoped]
        wins += diffs.count(1)
        losses += diffs.count(-1)
        effects.append(dict(chrom=chrom, n=len(scoped), delta=float(np.mean(diffs))))
    d = np.array([e["delta"] for e in effects])
    delta = float(np.mean(d))
    signs = itertools.product((-1, 1), repeat=len(d))
    extreme = sum(abs(np.mean(d * s)) >= abs(delta) - 1e-12 for s in signs)
    loo = [(sum(d)-x)/(len(d)-1) for x in d] if len(d) > 1 else []
    return dict(delta=delta, p=extreme / 2**len(d), permutations=2**len(d), extreme=int(extreme),
                wins=wins, losses=losses, loo=[min(loo), max(loo)] if loo else [],
                effects=effects)


def run():
    original, transfer, old = read("atlas"), read("transfer"), read("results")
    training = groups([r for r in original["blocks"] if r["chr"] in original["train"]])
    eligible = [catalog(v) for _, v in sorted(training.items()) if len(v) >= 4]
    models = {k: train(eligible, mask) for k, mask in MASKS.items()}
    testing = groups(transfer["blocks"])
    excluded = [dict(split="training", chrom=c, species=s, n=len(v))
                for (c,s), v in sorted(training.items()) if len(v) < 4]
    predictions, group_metrics = [], []
    for c, s in itertools.product(transfer["chromosomes"], ("bonobo", "chimp", "gorilla")):
        v = testing[c,s]
        if len(v) < 4:
            excluded.append(dict(split="transfer", chrom=c, species=s, n=len(v)))
            continue
        rows = score_group(catalog(v), models, old["weights"])
        predictions.extend(rows)
        group_metrics.append(dict(chrom=c, species=s, **metrics(rows)))
    panels = {}
    for name in ("bonobo", "originalSpecies"):
        rows = [r for r in predictions if (r["species"] == "bonobo") == (name == "bonobo")]
        panels[name] = dict(all=metrics(rows), ambiguous=metrics([r for r in rows if r["ambiguous"]]))
    summary = dict(protocolCommit="6f63a2aecea4e558f05c837437ad4429267ae4c0",
                   methods=METHODS, training=sum(len(g.y) for g in eligible), models=models, excluded=excluded,
                   panels=panels, groups=group_metrics, primary=primary([r for r in predictions if r["species"] == "bonobo"]))
    return summary, predictions


if __name__ == "__main__":
    study, predictions = run()
    save("study.json", study)
    save("predictions.json", predictions)
    print("Training:", study["training"], "Transfer:", len(predictions))
    for k, v in study["panels"].items():
        print(k, v["all"]["n"], v["all"]["methods"])
    print("Primary comparison:", study["primary"])
