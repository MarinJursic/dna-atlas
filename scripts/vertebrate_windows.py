"""Verify the display windows and PAX6 gap example against public references."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from urllib.parse import urlencode

from prepare import CACHE, DATA
from reference_letters import ENDPOINT, read_interval
from species_windows import API, WIDTH, extract, read

TRACK = "https://hgdownload.soe.ucsc.edu/hubs/VGP/vgp577way/bbi/hg38/hg38.vgp577way.bb"
ASSEMBLIES = {
    "human": "hg38",
    "chimp": "GCF_028858775.2",
    "bonobo": "GCF_029289425.2",
    "gorilla": "GCF_029281585.2",
    "dog": "GCF_011100685.1",
    "zebrafish": "GCA_944039275.1",
    "chicken": "GCF_016700215.2",
    "frog": "GCF_905171775.1",
}
# UCSC GenArk chromAlias tables for the exact assembly revisions above.
CHROMOSOMES = {
    "NC_072407.2": "9", "NC_086015.1": "2",
    "NC_073258.2": "9", "NC_085926.1": "2",
    "NC_073233.2": "9", "NC_086017.1": "2",
    "NC_049239.1": "18", "NC_049255.1": "34",
    "OX063314.1": "25", "OX063311.1": "22",
    "NC_052577.1": "5", "NC_052581.1": "9",
    "NC_053499.1": "11", "NC_053492.1": "4",
}
# Lowest included GRCh38 position, zero-based.
WINDOWS = {"PAX6": ("11", 31801584), "SOX2": ("3", 181712519)}
GAP_START = 31801779
GAP_WIDTH = 39
CAT_SPECIES = {"human": "homo_sapiens", "cat": "felis_catus"}
COMPLEMENT = str.maketrans("ACGT", "TGCA")


def verify(condition, message):
    if not condition:
        raise ValueError(message)


def read_blocks(name, chrom, start):
    directory = CACHE / "vertebrates"
    directory.mkdir(exist_ok=True, parents=True)
    dest = directory / f"{name}-{start}.json"
    if not dest.exists():
        script = Path(__file__).with_name("read-vertebrate-alignment.mjs")
        raw = subprocess.check_output(
            ["node", str(script), TRACK, f"chr{chrom}", str(start),
             str(start + WIDTH), *ASSEMBLIES.values()],
            timeout=90,
        )
        json.loads(raw)
        dest.write_bytes(raw)
    return json.loads(dest.read_bytes())


def crop_block(block, chrom, start, width=WIDTH, gaps=False):
    rows = {}
    for species, assembly in ASSEMBLIES.items():
        matches = [r for r in block["rows"] if r[1].startswith(assembly + ".")]
        if len(matches) != 1:
            return None
        _, name, row_start, size, strand, total, sequence = matches[0]
        acc = name.removeprefix(assembly + ".")
        row_start, size, total = map(int, (row_start, size, total))
        sequence = sequence.upper()
        verify(strand in "+-" and len(sequence.replace("-", "")) == size, f"Invalid MAF row for {species}")
        rows[species] = (acc, row_start, total, strand, sequence)

    acc, human_start, _, human_strand, human = rows["human"]
    verify(acc == f"chr{chrom}" and human_strand == "+" and human_start == block["start"], "Unexpected human MAF row")
    verify(all(len(row[-1]) == len(human) for row in rows.values()), "MAF row lengths differ")
    human_columns = [i for i, base in enumerate(human) if base != "-"]
    verify(len(human_columns) == block["end"] - block["start"], "The human MAF span and row differ")
    offset = start - human_start
    columns = range(human_columns[offset], human_columns[offset + width - 1] + 1)
    # Other species in the source can contribute insertions that are gaps in all
    # eight selected rows. Only those uninformative columns can be discarded.
    columns = [i for i in columns if any(row[-1][i] != "-" for row in rows.values())]
    alphabet = "ACGT-" if gaps else "ACGT"
    if (not gaps and len(columns) != width) or any(row[-1][i] not in alphabet for row in rows.values() for i in columns):
        return None

    result = {}
    for species, (acc, row_start, total, strand, aligned) in rows.items():
        first = row_start + len(aligned[: columns[0]].replace("-", ""))
        sequence = "".join(aligned[i] for i in columns)
        calls = sequence.replace("-", "")
        if strand == "-":
            first = total - first - len(calls)
            calls = calls.translate(COMPLEMENT)[::-1]
        assembly = ASSEMBLIES[species]
        result[species] = dict(
            chrom=chrom if species == "human" else CHROMOSOMES[acc],
            accession=acc,
            start=first,
            strand=1 if strand == "+" else -1,
            bases=calls,
            assembly="GRCh38" if species == "human" else assembly,
        )
        if gaps:
            result[species]["aligned"] = sequence
    return result


def add_cat(rows, chrom, start, width=WIDTH):
    params = [
        ("method", "EPO_EXTENDED"),
        ("species_set_group", "mammals"),
        ("compact", 0),
        ("content-type", "application/json"),
    ] + [("display_species_set", name) for name in CAT_SPECIES.values()]
    route = (
        f"/alignment/region/homo_sapiens/{chrom}:{start + 1}-{start + width}:1?"
        + urlencode(params)
    )
    blocks = read(route)
    verify(len(blocks) == 1, "The Ensembl human–cat window must be a single block")
    pair = extract(blocks[0], CAT_SPECIES, width)
    verify(
        pair["human"] == {key: rows["human"][key] for key in ("chrom", "start", "strand", "bases")},
        "Ensembl and Cactus disagree on the GRCh38 anchor",
    )
    cat = pair["cat"]
    address = f'{cat["chrom"]}:{cat["start"] + 1}..{cat["start"] + width}:1'
    reference = read(f"/sequence/region/felis_catus/{address}?content-type=application/json")
    parts = reference["id"].split(":")
    verify(parts[2:] == address.replace("..", ":").split(":"), "Ensembl cat reference returned a different interval")
    verify(reference["seq"].upper() == cat["bases"], "Ensembl cat reference letters differ")
    cat["assembly"] = parts[1]
    if "aligned" in rows["human"]:
        # The verified human–cat block is ungapped. Cat consumes no base
        # in columns inserted between consecutive GRCh38 positions.
        oriented = cat["bases"] if cat["strand"] == 1 else cat["bases"].translate(COMPLEMENT)[::-1]
        letters = iter(oriented)
        cat["aligned"] = "".join("-" if base == "-" else next(letters) for base in rows["human"]["aligned"])
    rows["cat"] = cat
    return API + route


def verified_rows(name, chrom, start, blocks, width=WIDTH, gaps=False):
    matches = [
        crop_block(block, chrom, start, width, gaps)
        for block in blocks
        if block["start"] <= start and block["end"] >= start + width
    ]
    matches = [rows for rows in matches if rows is not None]
    verify(len(matches) == 1, f"{name}: expected one Cactus block covering the selected rows, found {len(matches)}")
    rows = matches[0]

    def check_reference(item):
        species, row = item
        reference = read_interval((ASSEMBLIES[species], row["accession"], row["start"]))
        verify(reference.startswith(row["bases"]), f"{name}: {species} forward reference letters differ")

    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(check_reference, rows.items()))
    return rows


def build(name, chrom, start):
    rows = verified_rows(name, chrom, start, read_blocks(name, chrom, start))
    source = add_cat(rows, chrom, start)
    return dict(
        id=f"{name}-vertebrates", name=f"{name} (vertebrates)", catSource=source, rows=rows
    )


def build_gap_example():
    # The previously fetched indexed PAX6 block also covers this nearby slice.
    blocks = read_blocks("PAX6", *WINDOWS["PAX6"])
    rows = verified_rows("PAX6 gaps", "11", GAP_START, blocks, GAP_WIDTH, gaps=True)
    source = add_cat(rows, "11", GAP_START, GAP_WIDTH)
    columns = list(zip(*(row["aligned"] for row in rows.values())))
    verify(len(columns) == 41 and sum("-" in col for col in columns) == 10, "Unexpected PAX6 gap snapshot")
    return dict(name="PAX6 gaps", catSource=source, rows=rows)


def main():
    verify(116 in read("/info/data?content-type=application/json")["releases"], "Use Ensembl release 116 to rebuild the cat rows")
    catalog = dict(
        method="VGP 577-way Cactus with Ensembl Compara 116 cat rows joined through GRCh38",
        width=WIDTH,
        source=TRACK,
        reference=ENDPOINT,
        loci=[build(name, *position) for name, position in WINDOWS.items()],
        gapExample=build_gap_example(),
    )
    payload = (json.dumps(catalog, separators=(",", ":"), ensure_ascii=False) + "\n").encode()
    destination = DATA / "vertebrate-windows.json"
    if destination.exists():
        verify(destination.read_bytes() == payload, "An upstream result changed. Review the alignments before replacing the catalog.")
    destination.write_bytes(payload)
    print(f"{len(WINDOWS)} windows and the PAX6 gap example verified for {len(ASSEMBLIES) + 1} species.")
    print(f"SHA-256 {sha256(payload).hexdigest()}")


if __name__ == "__main__":
    main()
