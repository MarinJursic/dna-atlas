"""Rebuild the fixed, coordinate-only study panel from two published chain exports."""
import argparse
import gzip
import hashlib
import json
import re
import subprocess
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "work"
DATA = ROOT / "data"
BASE = "https://cgl.gi.ucsc.edu/data/cactus/t2t-apes/8-t2t-apes-2023v2/chains"
SPECIES = {"chimp": "GCA_028858775.2", "gorilla": "GCA_029281585.2"}
TRAIN = (3, 6, 8, 11)
TEST = (7, 12)
CHROMS = sorted(TRAIN + TEST)
WINDOW = (30_000_000, 80_000_000)
GAP = 10_000
MIN_SPAN = 100_000


def save(name, value):
    path = DATA / name
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, separators=(",", ":"), ensure_ascii=False) + "\n")
    tmp.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fetch(url, name, expected):
    dest = CACHE / name
    if not dest.exists():
        tmp = dest.with_suffix(".part")
        subprocess.run(["curl", "--fail", "--location", "--silent", "--show-error",
                        "--retry", "3", "--max-time", "1800", url, "-o", str(tmp)], check=True)
        if expected and sha(tmp) != expected:
            raise ValueError(f"Upstream revision differs: {name}")
        tmp.replace(dest)
    if expected and sha(dest) != expected:
        raise ValueError(f"Source digest differs: {name}")
    return dest


def assembly_aliases(path):
    result = {}
    for line in path.read_text().splitlines():
        if line.startswith("#"):
            continue
        name, _, chrom, _, accession, _, _, _, size, _ = line.split("\t")
        match = re.fullmatch(r"chr\w+_(?:hap1|mat|pat)_hsa(\d+)", name)
        if match and accession != "na":
            result[accession] = (int(match[1]), chrom, int(size))
    return result


def forward_interval(start, end, size, strand):
    assert strand in ("+", "-") and 0 <= start < end <= size
    return (start, end) if strand == "+" else (size - end, size - start)


def chain_runs(lines, aliases, chroms=CHROMS):
    """Combine contiguous chain links until a gap on either assembly reaches GAP."""
    active = False
    for line in lines:
        if line.startswith("chain "):
            _, _, human, hsize, hstrand, h, h_end, acc, asize, strand, a, a_end, chain = line.split()
            meta = aliases.get(acc)
            active = bool(meta and meta[0] in chroms and human == f"chr{meta[0]}"
                          and int(h) < WINDOW[1] and int(h_end) > WINDOW[0])
            if active:
                assert hstrand == "+" and int(asize) == meta[2]
                h0 = h = int(h)
                a0 = a = int(a)
                part = 0
            continue
        if not active or not line.strip():
            continue
        sizes = tuple(map(int, line.split()))
        assert len(sizes) in (1, 3) and sizes[0] > 0
        h += sizes[0]
        a += sizes[0]
        last = len(sizes) == 1
        cut = last or max(sizes[1:]) >= GAP
        if cut:
            part += 1
            if (WINDOW[0] <= h0 < h <= WINDOW[1] and
                    min(h - h0, a - a0) >= MIN_SPAN):
                start, end = forward_interval(a0, a, int(asize), strand)
                yield dict(chr=meta[0], apeChr=meta[1], acc=acc, hSize=int(hsize),
                           aSize=int(asize), h=[h0, h], a=[start, end], strand=strand,
                           chain=int(chain), part=part)
        if last:
            assert h == int(h_end) and a == int(a_end)
            active = False
        else:
            h += sizes[1]
            a += sizes[2]
            if cut:
                h0, a0 = h, a


def distinct_endpoints(rows):
    # Ambiguous identical endpoint records cannot serve as one-positive queries.
    for axis in ("h", "a"):
        counts = defaultdict(int)
        for row in rows:
            counts[(row["chr"], tuple(row[axis]))] += 1
        rows = [r for r in rows if counts[r["chr"], tuple(r[axis])] == 1]
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--init-lock", action="store_true", help="record first audited input revision")
    args = parser.parse_args()
    CACHE.mkdir(exist_ok=True)
    DATA.mkdir(exist_ok=True)
    lock = {} if args.init_lock else json.loads((DATA / "sources.json").read_text())
    inputs = {}

    def source(url, name):
        path = fetch(url, name, lock.get(name, {}).get("sha256"))
        inputs[name] = dict(url=url, sha256=sha(path), bytes=path.stat().st_size)
        return path

    blocks = []
    for species, acc in SPECIES.items():
        accession = acc.split("_")[1].split(".")[0]
        prefix = "/".join(accession[i:i+3] for i in range(0, 9, 3))
        url = f"https://hgdownload.soe.ucsc.edu/hubs/GCA/{prefix}/{acc}/{acc}_assembly_report.txt"
        aliases = assembly_aliases(source(url, f"{acc}.report"))
        name = f"hs1_vs_{acc}.chain.gz"
        with gzip.open(source(f"{BASE}/{name}", name), "rt") as lines:
            rows = sorted(chain_runs(lines, aliases), key=lambda r: (r["chr"], r["h"], r["a"]))
        rows = distinct_endpoints(rows)
        for n, row in enumerate(rows, 1):
            blocks.append(dict(id=f"{species[0].upper()}{n:04d}", species=species, **row))

    bands = {}
    # API timestamps vary. Pin the canonical coordinate subset, independent of its envelope.
    for chrom in CHROMS:
        url = f"https://api.genome.ucsc.edu/getData/track?genome=hs1;track=cytoBand;chrom=chr{chrom}"
        name = f"bands-{chrom}.json"
        path = fetch(url, name, None)
        response = json.loads(path.read_text())
        bands[str(chrom)] = [[b["chromStart"], b["chromEnd"], b["name"], b["gieStain"]]
                             for b in response["cytoBand"]]
        digest = hashlib.sha256(json.dumps(bands[str(chrom)], separators=(",", ":")).encode()).hexdigest()
        inputs[name] = dict(url=url, coordinateSha256=digest, records=len(bands[str(chrom)]))
    if not args.init_lock and inputs != lock:
        raise ValueError("Source manifest changed. Inspect revisions before accepting.")
    if args.init_lock:
        save("sources.json", inputs)
    save("atlas.json", dict(train=TRAIN, test=TEST, blocks=blocks, bands=bands))
    print(f"{len(blocks)} paired spans from {len(CHROMS)} human chromosomes")
    for chrom in CHROMS:
        for species in SPECIES:
            group = [r for r in blocks if r["chr"] == chrom and r["species"] == species]
            print(chrom, species, len(group), sum(r["strand"] == "-" for r in group), "reverse")


if __name__ == "__main__":
    main()
