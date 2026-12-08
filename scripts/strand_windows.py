"""Find a small ungapped window in each held-out pairing, using chain coordinates only."""
import gzip
import json
from collections import defaultdict

from prepare import CACHE, DATA, SPECIES, fetch, forward_interval, save
from transfer import CHAIN

WIDTH = 121


def extract(lines, blocks, width=WIDTH):
    by_chain = defaultdict(list)
    for block in blocks:
        by_chain[block["chain"]].append(block)
    best = {}
    pending = []
    for line in lines:
        if line.startswith("chain "):
            _, _, human, _, hstrand, h, _, acc, size, strand, a, _, chain = line.split()
            pending = sorted(by_chain.get(int(chain), ()), key=lambda b: b["h"][0], reverse=True)
            if pending:
                assert all(human == f'chr{b["chr"]}' and hstrand == "+" and acc == b["acc"]
                           and int(size) == b["aSize"] and strand == b["strand"] for b in pending)
                h, a, size = int(h), int(a), int(size)
        elif pending and line.strip():
            lengths = list(map(int, line.split()))
            count = lengths[0]
            while pending and pending[-1]["h"][1] <= h:
                pending.pop()
            if pending:
                block = pending[-1]
                left, right = block["h"]
                lo, hi = max(left, h), min(right, h + count)
                if hi - lo >= width:
                    ideal = (left + right - width) // 2
                    start = max(lo, min(hi - width, ideal))
                    target, end = forward_interval(a + start - h, a + start - h + width, size, strand)
                    assert block["a"][0] <= target < end <= block["a"][1]
                    entry = (abs(start - ideal), start, target)
                    key = block["id"]
                    if key not in best or entry < best[key]:
                        best[key] = entry
            if len(lengths) == 3:
                h += count + lengths[1]
                a += count + lengths[2]
    assert set(best) == {b["id"] for b in blocks}
    return {key: [start, target] for key, (_, start, target) in best.items()}


def main():
    blocks = json.loads((DATA / "transfer.json").read_text())["blocks"]
    ids = {q["id"] for q in json.loads((DATA / "predictions.json").read_text())}
    sources = {}
    for filename in ["sources.json", "transfer-sources.json"]:
        sources.update(json.loads((DATA / filename).read_text()))
    windows = {}
    CACHE.mkdir(exist_ok=True)
    for species, filename in {"bonobo": CHAIN, **{s: f"hs1_vs_{a}.chain.gz" for s, a in SPECIES.items()}}.items():
        source = sources[filename]
        path = fetch(source["url"], filename, source["sha256"])
        with gzip.open(path, "rt") as lines:
            windows.update(extract(lines, [b for b in blocks if b["species"] == species and b["id"] in ids]))
    assert set(windows) == ids
    save("strand-windows.json", dict(width=WIDTH, starts=dict(sorted(windows.items()))))
    print(f"{len(windows)} windows of {WIDTH} aligned positions")


if __name__ == "__main__":
    main()
