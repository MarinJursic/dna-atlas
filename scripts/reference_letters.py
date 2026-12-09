"""Read only the two existing 121-base reference intervals for each display window."""

import argparse
import hashlib
import json
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from prepare import CACHE, DATA, SPECIES, save
from transfer import BONOBO

GENOMES = {"human": "hs1", "bonobo": BONOBO, **SPECIES}
ENDPOINT = "https://api.genome.ucsc.edu/getData/sequence"
LIMIT = 121
CATALOG_SHA = "58bba09f85d9a637f1b6a60cfc610c4e4e0b2eb872bb0c3fe25f7442f66509ac"
lock = threading.Lock()
last_request = 0.0


def read_interval(key):
    global last_request
    genome, chrom, start = key
    query = dict(genome=genome, chrom=chrom, start=start, end=start + LIMIT)
    directory = CACHE / "reference-letters"
    directory.mkdir(exist_ok=True, parents=True)
    file = directory / f"{genome}_{chrom}_{start}.json"
    for attempt in range(5):
        if file.exists():
            reply = json.loads(file.read_text())
        else:
            with lock:
                time.sleep(max(0, last_request + 0.42 - time.monotonic()))
                last_request = time.monotonic()
            try:
                request = Request(
                    ENDPOINT + "?" + urlencode(query),
                    headers={"User-Agent": "Human-Ape-Chromosome-Atlas/2.8"},
                )
                with urlopen(request, timeout=30) as r:
                    reply = json.load(r)
            except (HTTPError, URLError, TimeoutError) as e:
                if isinstance(e, HTTPError) and e.code not in (429, 500, 502, 503, 504):
                    raise
                if attempt == 4:
                    raise
                time.sleep(2 ** (attempt + 1))
                continue
        if any(reply.get(k) != v for k, v in query.items()):
            raise ValueError(f"UCSC returned a different interval for {key}")
        letters = reply["dna"].upper()
        if not re.fullmatch(r"[ACGTRYSWKMBDHVN]{121}", letters):
            raise ValueError(f"Invalid alphabet or length for {key}")
        if not file.exists():
            tmp = file.with_suffix(".tmp")
            tmp.write_text(json.dumps(reply))
            tmp.replace(file)
        return letters


def main():
    window_file = DATA / "strand-windows.json"
    windows = json.loads(window_file.read_text())
    assert windows["width"] == LIMIT
    records = {
        b["id"]: b for b in json.loads((DATA / "transfer.json").read_text())["blocks"]
    }
    pairs = {}
    for key, (h, a) in windows["starts"].items():
        b = records[key]
        assert (
            b["h"][0] <= h <= b["h"][1] - LIMIT and b["a"][0] <= a <= b["a"][1] - LIMIT
        )
        pairs[key] = (
            ("hs1", f'chr{b["chr"]}', h),
            (GENOMES[b["species"]], b["acc"], a),
        )
    intervals = sorted({item for pair in pairs.values() for item in pair})
    with ThreadPoolExecutor(max_workers=3) as pool:
        calls = dict(zip(intervals, pool.map(read_interval, intervals)))
    rows = {k: [calls[x] for x in pair] for k, pair in pairs.items()}
    catalog = dict(
        source=ENDPOINT,
        genomes=GENOMES,
        orientation="assembly-forward",
        width=LIMIT,
        windowSHA256=hashlib.sha256(window_file.read_bytes()).hexdigest(),
        rows=rows,
    )
    encoded = (
        json.dumps(catalog, separators=(",", ":"), ensure_ascii=False) + "\n"
    ).encode()
    if hashlib.sha256(encoded).hexdigest() != CATALOG_SHA:
        raise ValueError("Reference catalog differs from the verified release")
    save("strand-references.json", catalog)
    print(
        f"{len(rows)} paired windows; {len(intervals)} unique 121-base intervals. SHA-256:",
        hashlib.sha256((DATA / "strand-references.json").read_bytes()).hexdigest(),
    )


def verify_samples():
    """Compare four independently served GenBank records, including the opening view."""
    windows = json.loads((DATA / "strand-windows.json").read_text())["starts"]
    letters = json.loads((DATA / "strand-references.json").read_text())["rows"]
    records = {
        b["id"]: b for b in json.loads((DATA / "transfer.json").read_text())["blocks"]
    }
    # CHM13 chromosome 4 accession is listed in UCSC's hs1.chromAlias.txt.
    for key, side in (("TB0010", 0), ("TB0010", 1), ("TC0001", 1), ("TG0001", 1)):
        start = windows[key][side]
        acc = "CP068274.2" if side == 0 else records[key]["acc"]
        params = dict(
            db="nuccore",
            id=acc,
            seq_start=start + 1,
            seq_stop=start + LIMIT,
            strand=1,
            rettype="fasta",
            retmode="text",
        )
        endpoint = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?"
        with urlopen(endpoint + urlencode(params), timeout=30) as reply:
            header, *lines = reply.read().decode().splitlines()
        assert header.split()[0] == f">{acc}:{start+1}-{start+LIMIT}"
        assert "".join(lines).upper() == letters[key][side]
        print(key, acc, f"{start+1}–{start+LIMIT}", "121/121 verified")
        time.sleep(0.35)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--verify-samples", action="store_true", help=verify_samples.__doc__
    )
    if parser.parse_args().verify_samples:
        verify_samples()
    else:
        main()
