"""Locate the human RPE65 annotation inside one frozen held-out alignment."""
import argparse
import gzip
import json
from urllib.request import urlopen

from prepare import CACHE, DATA, fetch, forward_interval
from transfer import CHAIN

URL = "https://api.ncbi.nlm.nih.gov/datasets/v2/gene/id/6121/dataset_report"
SOURCE = DATA / "sight-annotation.json"
OUTPUT = DATA / "sight.json"


def annotate():
    with urlopen(URL, timeout=30) as response:
        gene = json.load(response)["reports"][0]["gene"]
    record, = (a for a in gene["annotations"] if a["assembly_accession"] == "GCF_009914755.1")
    locus, = record["genomic_locations"]
    assert gene["symbol"] == "RPE65" and locus["genomic_accession_version"] == "NC_060925.1"
    return dict(symbol=gene["symbol"], source=URL, assembly=record["assembly_accession"],
                release=record["annotation_name"], accession=locus["genomic_accession_version"],
                inclusive=locus["genomic_range"])


def project_links(lines, block, interval):
    """Intersect the annotation with each ungapped link. Orient clipped ends last."""
    segments = []
    active = False
    for line in lines:
        if line.startswith("chain "):
            _, _, human, _, hstrand, h, _, target, size, strand, a, _, chain = line.split()
            active = int(chain) == block["chain"] and target == block["acc"] and human == "chr1"
            if active:
                assert hstrand == "+" and strand == block["strand"] and int(size) == block["aSize"]
                h, a, size = int(h), int(a), int(size)
        elif active and line.strip():
            lengths = list(map(int, line.split()))
            count = lengths[0]
            lo, hi = max(h, interval[0]), min(h + count, interval[1])
            if lo < hi:
                target = forward_interval(a + lo - h, a + hi - h, size, strand)
                segments.append(([lo, hi], list(target)))
            if len(lengths) == 1 or h + count >= interval[1]:
                break
            h += count + lengths[1]
            a += count + lengths[2]
    return segments


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-source", action="store_true", help="compare today's NCBI record with the pinned annotation")
    args = parser.parse_args()
    pinned = json.loads(SOURCE.read_text())
    if args.check_source and pinned != annotate():
        raise ValueError("NCBI annotation revision changed. Review before updating.")
    ref = pinned["inclusive"]
    span = [int(ref["begin"]) - 1, int(ref["end"])]
    blocks = json.loads((DATA / "transfer.json").read_text())["blocks"]
    block, = (b for b in blocks if b["species"] == "bonobo" and b["chr"] == 1
              and b["h"][0] <= span[0] and span[1] <= b["h"][1])
    record = json.loads((DATA / "transfer-sources.json").read_text())[CHAIN]
    CACHE.mkdir(exist_ok=True)
    chain = fetch(record["url"], CHAIN, record["sha256"])
    with gzip.open(chain, "rt") as lines:
        links = project_links(lines, block, span)
    assert links and all(block["a"][0] <= a < b <= block["a"][1] for _, (a, b) in links)
    result = dict(symbol=pinned["symbol"], block=block["id"], human=span,
                  bonoboEnvelope=[min(a for _, (a, _) in links), max(b for _, (_, b) in links)],
                  alignedBases=sum(hi - lo for (lo, hi), _ in links), linkCount=len(links))
    OUTPUT.write_text(json.dumps(result, indent=2) + "\n")
    print(result)


if __name__ == "__main__":
    main()
