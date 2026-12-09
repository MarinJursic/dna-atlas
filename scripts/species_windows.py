"""Rebuild two six-mammal display windows from Ensembl Compara release 116."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from urllib.parse import urlencode
from urllib.request import urlopen
from time import sleep
from urllib.error import URLError

from prepare import CACHE, DATA

API = "https://rest.ensembl.org"
SPECIES = {
    "human": "homo_sapiens",
    "chimp": "pan_troglodytes",
    "bonobo": "pan_paniscus",
    "gorilla": "gorilla_gorilla",
    "cat": "felis_catus",
    "dog": "canis_lupus_familiaris",
}
# One-based GRCh38 starts in the selected human gene intervals.
LOCI = {"PAX6": ("11", 31801527), "SOX2": ("3", 181712844)}
WIDTH = 121


def read(route):
    cache = CACHE / "ensembl-116"
    cache.mkdir(parents=True, exist_ok=True)
    file = cache / (sha256(route.encode()).hexdigest() + ".json")
    if not file.exists():
        for attempt in range(4):
            try:
                with urlopen(API + route, timeout=40) as response:
                    raw = response.read()
                json.loads(raw)
                file.write_bytes(raw)
                break
            except (TimeoutError, URLError):
                if attempt == 3:
                    raise
                sleep(2**attempt)
    return json.loads(file.read_bytes())


def extract(block, targets, width=WIDTH):
    """Drop all-gap columns among our species; preserve every genuine insertion."""
    rows = {}
    for species, latin in targets.items():
        matches = [r for r in block["alignments"] if r["species"] == latin]
        if len(matches) != 1:
            raise ValueError(f"{latin} has {len(matches)} placements")
        rows[species] = matches[0]
    assert len({len(r["seq"]) for r in rows.values()}) == 1
    cols = [
        c
        for c in zip(*(r["seq"].upper() for r in rows.values()))
        if any(x != "-" for x in c)
    ]
    assert len(cols) == width and all(x in "ACGT" for c in cols for x in c)
    result = {}
    for index, (species, row) in enumerate(rows.items()):
        assert row["end"] - row["start"] + 1 == width and row["strand"] in (-1, 1)
        seq = "".join(c[index] for c in cols)
        if row["strand"] == -1:
            seq = seq.translate(str.maketrans("ACGT", "TGCA"))[::-1]
        result[species] = dict(
            chrom=row["seq_region"],
            start=row["start"] - 1,
            strand=row["strand"],
            bases=seq,
        )
    return result


def build(name, chrom, start):
    params = [
        ("method", "EPO_EXTENDED"),
        ("species_set_group", "mammals"),
        ("compact", 0),
        ("content-type", "application/json"),
    ] + [("display_species_set", s) for s in SPECIES.values()]
    route = (
        f"/alignment/region/homo_sapiens/{chrom}:{start}-{start+WIDTH-1}:1?"
        + urlencode(params)
    )
    blocks = read(route)
    assert len(blocks) == 1
    rows = extract(blocks[0], SPECIES)
    assert rows["human"]["start"] == start - 1 and rows["human"]["strand"] == 1

    def verify(item):
        species, r = item
        locus = f'{r["chrom"]}:{r["start"]+1}..{r["start"]+WIDTH}:1'
        result = read(
            f"/sequence/region/{SPECIES[species]}/{locus}?content-type=application/json"
        )
        parts = result["id"].split(":")
        assert parts[2:] == [
            r["chrom"],
            str(r["start"] + 1),
            str(r["start"] + WIDTH),
            "1",
        ]
        assert result["seq"].upper() == r["bases"]
        r["assembly"] = parts[1]

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(verify, rows.items()))
    return dict(name=name, source=API + route, rows=rows)


def main():
    if 116 not in read("/info/data?content-type=application/json")["releases"]:
        raise RuntimeError(
            "Use an Ensembl release 116 REST archive to rebuild this catalog."
        )
    data = dict(
        release=116,
        method="92 eutherian mammals EPO-Extended",
        width=WIDTH,
        loci=[build(k, *v) for k, v in LOCI.items()],
    )
    encoded = json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n"
    dest = DATA / "species-windows.json"
    if dest.exists() and dest.read_text() != encoded:
        raise ValueError(
            "A source changed. Check its coordinates and assembly before updating the catalog."
        )
    dest.write_text(encoded)
    print(
        f"{len(LOCI)} loci, {len(SPECIES)} species; verified each interval against its forward reference."
    )


if __name__ == "__main__":
    main()
