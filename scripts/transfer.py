"""Rebuild the transfer catalogs from pinned, public alignment metadata."""
import argparse
import gzip
import json
from prepare import CACHE, DATA, SPECIES, assembly_aliases, chain_runs, distinct_endpoints, fetch, save, sha

CHROMS = (1, 4, 9, 10, 13, 16, 18, 20)
BONOBO = "GCA_028858825.2"
CHAIN = "hs1_vs_mPanPan1.1.chain.gz"
SOURCES = {
    CHAIN: "https://cgl.gi.ucsc.edu/data/cactus/t2t-apes/10-t2t-apes-mc-2023v2/chains/" + CHAIN,
    BONOBO + ".report": "https://hgdownload.soe.ucsc.edu/hubs/GCA/028/858/825/" + BONOBO + "/" + BONOBO + "_assembly_report.txt",
}


def main(init_lock):
    CACHE.mkdir(exist_ok=True)
    old = json.loads((DATA / "sources.json").read_text())
    lock = {} if init_lock else json.loads((DATA / "transfer-sources.json").read_text())
    sources = {}
    for name, url in SOURCES.items():
        path = fetch(url, name, None if init_lock else lock[name]["sha256"])
        sources[name] = dict(url=url, sha256=sha(path), bytes=path.stat().st_size)
    if not init_lock and sources != lock:
        raise ValueError("Transfer source manifest changed")
    blocks = []
    for species, acc in {**SPECIES, "bonobo": BONOBO}.items():
        name = CHAIN if species == "bonobo" else f"hs1_vs_{acc}.chain.gz"
        files = {**old, **sources}
        def pinned(key):
            return fetch(files[key]["url"], key, files[key]["sha256"])
        aliases = assembly_aliases(pinned(acc + ".report"))
        with gzip.open(pinned(name), "rt") as lines:
            rows = sorted(chain_runs(lines, aliases, CHROMS), key=lambda r: (r["chr"], r["h"], r["a"]))
        for i, row in enumerate(distinct_endpoints(rows), 1):
            blocks.append(dict(id=f"T{species[0].upper()}{i:04d}", species=species, **row))
    if init_lock:
        save("transfer-sources.json", sources)
    save("transfer.json", dict(chromosomes=CHROMS, blocks=blocks))
    print(len(blocks), "derived transfer pairs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--init-lock", action="store_true")
    main(parser.parse_args().init_lock)
