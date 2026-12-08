# Comparative Chromosome Atlas

Explore published corresponding regions across human, chimpanzee and gorilla. Then test a concrete research question on eight unseen human chromosomes and a third ape species. **When exact interval length is already informative, how much does learned neighborhood geometry add?**

[Download the offline atlas](https://github.com/MarinJursic/comparative-chromosome-atlas/releases/download/v2.0.0/Comparative-Chromosome-Atlas.html) · [Frozen protocol](docs/PROTOCOL.md) · [Mathematical methods and results](docs/STUDY.md) · [Version history](CHANGELOG.md)

![Working atlas showing the human chromosome 12 window, two ape tracks and a selected reverse-strand span](outputs/Atlas-desktop.png)

## What the experiment found

The learned one-to-one assignment recovered **89/91** published bonobo partners at rank one. Matching by exact length under the same constraint recovered **83/91**. Averaging the paired difference equally across eight chromosomes gave **+6.16 percentage points**. Three chromosomes improved and five tied. The exact two-sided chromosome sign-flip test gave **p = 0.25**. The direction is encouraging, with limited evidence for a general advantage.

| Transfer panel | Method | Top 1 | Top 3 | Mean reciprocal rank |
| --- | --- | ---: | ---: | ---: |
| Bonobo · 10-way Minigraph-Cactus | Learned joint | 89/91 | 91/91 | .989 |
| | Exact length, joint | 83/91 | 91/91 | .956 |
| | Learned, independent | 86/91 | 91/91 | .971 |
| | Exact length, independent | 83/91 | 91/91 | .956 |
| Chimpanzee + gorilla · 8-way Progressive Cactus | Learned joint | 180/202 | 201/202 | .937 |
| | Exact length, joint | 171/202 | 197/202 | .910 |
| | Learned, independent | 173/202 | 199/202 | .918 |
| | Exact length, independent | 175/202 | 200/202 | .924 |

The historical binned model recovered 79/106 partners on chromosomes 7 and 12. A subsequently checked exact-length rule recovered 90/106. That loss motivated the [protocol committed before the new evaluation](https://github.com/MarinJursic/comparative-chromosome-atlas/commit/6f63a2aecea4e558f05c837437ad4429267ae4c0). The follow-up fits a constrained metric on 129 training pairs and evaluates every candidate in 22 fresh chromosome–species catalogs. Both sides come from existing alignments, which makes lengths unusually informative. The result concerns retrieval in a complete supplied catalog.

## Explore the release

Download the HTML above and open it in a current browser. It includes the data, results, graphics and fonts. From a checkout, run `npm start` with Node 22+ and open the printed local URL.

- **Atlas** links three independently scaled tracks. Select a ribbon, zoom the tracks together or use the keyboard and block selector to inspect coordinates and strand.
- **Experiment** replays the original model and its exact-length control. Inspect the published partner beside the model’s candidate and locate the block on the map.
- **Transfer** compares joint and independent predictions, filters similar-length candidates, exposes feature ablations and shows individual errors. The query inspector opens on a miss when one is available.
- **Sources** explains the assemblies, coordinate conventions and attribution. Print any view or use the standalone edition offline.

[Orion case study](outputs/Orion-case-study.md) · [Transfer study screenshot](outputs/Atlas-transfer-study.png) · [Historical query inspector](outputs/Atlas-held-out-comparison.png) · [Mobile atlas](outputs/Atlas-mobile.png)

## Reproduce and verify

The offline viewer requires only a browser. Verification uses Node 22+, Python 3.9–3.12 with the pinned scientific packages, and Chrome or Chromium. Python 3.11 is used in CI. The commands below start from the committed coordinate catalogs and require no upstream alignment downloads.

~~~sh
python3 -m venv work/venv
. work/venv/bin/activate
python -m pip install -r requirements-research.txt
npm ci
npm test
python scripts/evaluate.py        # reproduce historical study and exact-length control
python scripts/verify_study.py    # refit all models and compare every saved prediction
npm run export                   # one self-contained HTML
npm run browser-test             # desktop, mobile, keyboard, offline, print and axe checks
~~~

To recreate the derived catalogs and result files, run the following from the same environment. Source downloads go to ignored work/ and require curl. The input hashes are checked before processing. The optional screenshot command uses installed Chrome. Set BROWSER_PATH to select a Chromium binary.

~~~sh
python scripts/prepare.py
python scripts/transfer.py
python scripts/evaluate.py
python scripts/study.py
npm run export
npm run browser-test -- --capture
~~~

| Evidence | Location |
| --- | --- |
| Per-query placements, predictions and forced-edge cost | [Predictions](data/predictions.json) · [field definitions](docs/STUDY.md#reading-the-artifacts) |
| Fold losses, weights, full tables and chromosome effects | [Study results](data/study.json) |
| Alignment accessions, strand and source chain/segment | [Atlas](data/atlas.json) · [transfer coordinates](data/transfer.json) |
| Source URLs, revisions and checksums | [Historical inputs](data/sources.json) · [bonobo inputs](data/transfer-sources.json) |
| Coordinate derivation and original study | [Atlas methods](docs/ATLAS.md) |
| Code verification | [Mathematical oracles](tests/test_matching.py) · [workflow](.github/workflows/verify.yml) |

Data derive from the T2T-Primates release associated with Yoo et al. (2025). The original alignment data are CC0. Font licenses, cytoband terms, interface credits and project rights are recorded separately. [UCSC alignment release](https://cglgenomics.ucsc.edu/february-2024-t2t-apes/) · [Nature paper](https://doi.org/10.1038/s41586-025-08816-3) · [Attribution and rights](docs/ATTRIBUTION.md)
