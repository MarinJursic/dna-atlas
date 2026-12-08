# Comparative Chromosome Atlas

Trace corresponding chromosome regions across human, chimpanzee and gorilla. A linked ribbon map shows their location, order and orientation. The experiment asks whether an interval’s position, size and neighbors can identify its published partner among supplied candidate intervals.

[Offline atlas](outputs/Comparative-Chromosome-Atlas.html) · [Desktop](outputs/Atlas-desktop.png) · [Held-out comparison](outputs/Atlas-held-out-comparison.png) · [Mobile](outputs/Atlas-mobile.png)

![Chromosome 12 alignment spans in three assemblies](outputs/Atlas-desktop.png)

## Open and explore

Download the standalone HTML and open it in a browser. It contains the fonts, interval data, evaluation and application. To run from source, use Node 22+ and run the following command.

~~~sh
npm start
~~~

Open [the local atlas](http://127.0.0.1:4173). The server binds to loopback. Set PORT to change the port.

- Pick a chromosome, then select a ribbon or use the block selector. Tab to the selected ribbon and use Left or Right to traverse visible blocks in human coordinate order.
- Use + and − for linked zoom up to 8×. Zoom centers on the selected block. Pick another block in the selector to move the focal region. **Fit** restores the window.
- Open **Compare held-out match** to inspect a block’s ranking. Filter the experiment to top-1 misses or reverse-strand misses. **Locate published block** returns to the map and expands to the study interval if needed.
- **Print view** prints the current page. The map uses landscape and keeps the selected coordinates and source credit.

## Release summary

Comparative Chromosome Atlas maps published alignment spans across three primate assemblies. A trained coordinate-based ranker placed the published partner first for **79 of 106** held-out queries and in the first three for **99 of 106**. A nearest-relative-position baseline recovered **10** and **40**, respectively. The experiment measures retrieval within a curated alignment atlas.

| Method | Top 1 | Top 3 |
| --- | ---: | ---: |
| Trained ranker | 79/106 (74.5%) | 99/106 (93.4%) |
| Relative chromosome position | 10/106 (9.4%) | 40/106 (37.7%) |
| Length band only | 42/106 (39.6%) | 89/106 (84.0%) |
| Order only | 44/106 (41.5%) | 61/106 (57.5%) |

## Data and provenance

The [February 2024 UCSC CGL release](https://cglgenomics.ucsc.edu/february-2024-t2t-apes/) accompanies [Yoo et al., *Complete sequencing of ape genomes*, Nature (2025)](https://doi.org/10.1038/s41586-025-08816-3). The study uses coordinate-only UCSC chain exports from the 8-way primary-assembly alignment 8-t2t-apes-2023v2 (Cactus v2.7.1). The source directory dates the exports to 8 April 2024.

| Track | Assembly | Input |
| --- | --- | --- |
| Human (*Homo sapiens*) | CHM13 v2.0, hs1 | Human side of both chains |
| Chimpanzee (*Pan troglodytes*) | GCA_028858775.2 | [hs1→chimp chain](https://cgl.gi.ucsc.edu/data/cactus/t2t-apes/8-t2t-apes-2023v2/chains/hs1_vs_GCA_028858775.2.chain.gz) |
| Gorilla (*Gorilla gorilla*) | GCA_029281585.2 | [hs1→gorilla chain](https://cgl.gi.ucsc.edu/data/cactus/t2t-apes/8-t2t-apes-2023v2/chains/hs1_vs_GCA_029281585.2.chain.gz) |

Inputs were acquired on 8 December 2026. [The source manifest](data/sources.json) contains URLs, byte counts and SHA-256 digests of the chains and GenBank assembly reports. The reports resolve each ape sequence accession to its cytogenetic chromosome number and human-homolog suffix. The dataset retains the target accession, original chain ID and ordinal of the segment within that chain.

The [UCSC hs1 cytobands](https://genome.ucsc.edu/cgi-bin/hgTrackUi?db=hs1&g=cytoBand) are mapped from GRCh38 and provide approximate human band labels. The manifest pins each chromosome’s canonical band-coordinate digest because API responses include a retrieval timestamp. The window ideograms use the band stain values and a bracket for the chosen window. The inspector reports the band at the human midpoint. [Ensembl Compara](https://static.ensembl.org/info/genome/compara/index.html) supplies background on comparative annotation. The empirical pairings come from the UCSC release.

### Processing

1. Read the chains and assembly reports. Use the same-homolog chromosomes 3, 6, 7, 8, 11 and 12 on hs1.
2. Walk every aligned link in the retained chains. Start a new span when the intervening gap reaches 10,000 bp on either assembly. A span starts at its first link and ends immediately after its last link. Preserve its 1-based segment ordinal in the original chain, including earlier segments outside the panel.
3. Require both spans to cover at least 100,000 bp and the entire human span to fit in [30,000,000, 80,000,000). Remove ambiguous identical human endpoints, then ambiguous identical ape endpoints within each species and chromosome. The retained spans may overlap and can contain smaller internal gaps.
4. For a minus-strand ape interval [s, e) on a chromosome of length L, store [L − e, L − s). All axes run forward. The ribbon connects opposite endpoints on reverse mappings. Its interior interpolates between endpoints. Use the original chain links for base-level correspondence.
5. The three opening windows use chr7 [38, 58) Mb, chr8 [31, 64) Mb and chr12 [37, 68) Mb. Each map displays all retained spans wholly inside its human window. Each ape axis fits its own span extent. Tick labels belong to that track. Blank space can arise from filtering.

## Experiment

Each retained pair supplies one human query and one published ape partner. For each species and human chromosome, form a fixed catalog of **every distinct ape interval in the panel**. Deduplicate and sort each axis independently by midpoint and coordinates. Every query ranks the same full catalog for its group. The alternatives include real local neighbors, similar lengths and overlapping records. Candidate enumeration never consults the query’s positive index.

| Human chromosome | Split | Chimpanzee | Gorilla |
| --- | --- | ---: | ---: |
| 3 | Train | 4 | 3 |
| 6 | Train | 29 | 21 |
| 8 | Train | 12 | 11 |
| 11 | Train | 25 | 27 |
| 7 | Test | 37 | 33 |
| 12 | Test | 18 | 18 |
| **Total** | **132 train / 106 test** | **125** | **113** |

The six inputs are absolute distances in normalized chromosome midpoint and its reflection, normalized catalog order and its reflection, binned span length, and flanking binned lengths. Midpoint uses full chromosome length. Order uses the midpoint rank percentile in the catalog. Length uses floor(2 × log₂(span in bp)), giving half-octave bins. Flanking length compares the sorted bins of the neighboring intervals on either side in midpoint order. At a catalog edge the missing neighbor takes the current bin. IDs, chain membership, paired endpoint IDs, strand, overlap with the gold partner, reference scores and confidence values are excluded from features.

The model is linear with one softmax over the catalog per query. Full-batch Adam minimizes mean listwise cross-entropy plus L2 regularization. It starts at zero weights and runs 300 steps with learning rate 0.045 and L2 coefficient 0.002. Feature scaling and training settings are fixed in [the executable experiment](scripts/evaluate.py). The holdout receives no fitting or hyperparameter search. Scores break ties by target coordinate order. The position baseline chooses the nearest normalized midpoint. The other controls isolate length and forward order.

Metrics count one hit if the exact paired target lands at rank ≤ k, then pool hits across queries. Target accessions and human chromosomes are disjoint between training and test. Both species for a human chromosome stay together.

| Held-out group | Catalog / queries | Ranker top 1 / top 3 | Position top 1 / top 3 |
| --- | ---: | ---: | ---: |
| Chr7 → chimpanzee | 37 | 27 / 34 | 7 / 26 |
| Chr7 → gorilla | 33 | 28 / 31 | 1 / 6 |
| Chr12 → chimpanzee | 18 | 12 / 17 | 1 / 4 |
| Chr12 → gorilla | 18 | 12 / 17 | 1 / 4 |

### Two misses worth inspecting

- **C0045, chr7 → chimpanzee.** The reverse published partner at [68,124,428, 68,430,975) ranked fourth of 37. The winner C0046 lies at [62,172,428, 62,483,453). Their human intervals overlap almost entirely and both targets have similar lengths. Several chains can be plausible descriptions of the same neighborhood. No repeat annotation was used to assign a cause.
- **G0110, chr12 → gorilla.** The reverse partner at [37,931,315, 40,444,005) ranked fourth of 18. The first-ranked candidate G0113 belongs to a forward chain at [81,265,358, 84,595,431). In all, the model recovered 35/52 reverse-strand queries and 44/54 forward-strand queries at rank one.

The catalogs contain known alignment-derived intervals. Their paired origin helps explain why coarse length alone does well. The ranker assumes the target chromosome and candidate inventory are supplied. Accuracy measures agreement with the release’s pairings. Genome-wide discovery and independent validation of structural variants are outside the evaluation. Reverse mappings can reflect the assemblies’ coordinate orientation. Adjacent spans and the two comparisons of a human chromosome share structure. With two held-out chromosomes, percentages are descriptive and query-level binomial intervals would overstate independent support.

## Reproduce and verify

Requirements are Python 3.9+, curl, Node 22+ and, for browser verification, Google Chrome or a Chromium executable. Production use and model fitting have no package dependencies.

~~~sh
npm ci
python3 scripts/prepare.py       # download pinned inputs to work/ and derive the panel
python3 scripts/evaluate.py      # fit and score; writes data/results.json
npm run export                  # standalone offline edition
npm test                        # coordinate fixtures, empirical contracts, geometry
npm run browser-test            # browser and automated accessibility checks
~~~

To rebuild screenshots use `npm run browser-test -- --capture`. It also creates a temporary landscape print proof under work/. For a custom Chromium set BROWSER_PATH to its executable. Run `git diff --exit-code -- data outputs/Comparative-Chromosome-Atlas.html` after rebuilding to check reproducibility. Raw chains and intermediates are excluded from Git. The app and ranker can run entirely from the cached derived JSON. Use --init-lock only when intentionally auditing a source revision.

Browser checks exercise six viewport widths (320, 390, 535, 768, 1024 and 1440), coordinate selection, linked zoom, keyboard traversal, query filters, displayed metrics, cross-navigation, print rules and an offline file open with the network disabled. The fabricated chain in tests/test_analysis.py exercises orientation and exact gap boundaries. All visible records use the empirical panel.

## Design and rights

- The [Gonski Data Lab](https://www.awwwards.com/sites/gonski-data-lab) reference led to using the live comparison as the main image.
- [Qatar Museums Online Collection](https://www.awwwards.com/sites/online-collection) informed the window index and persistent record alongside the object being examined.
- [Sci-Fi Bioinformatics Dashboard UI](https://dribbble.com/shots/27398378-Sci-Fi-Bioinformatics-Dashboard-UI) informed the hierarchy of plot, controls and detail. The atlas uses a paper ground, one rust accent and serif display type.
- [JBrowse’s synteny examples](https://jbrowse.org/jb2/demos/) supplied the closer scientific interaction reference for independent tracks and selected correspondences. The Inspo map/diagram study informed the generous plotting area.
- The [T2T-Primates release terms](https://github.com/marbl/Primates/blob/a43cfc2a402e0c8727803064fe942806f369c72d/README.md#data-reuse-and-license) dedicate project data to the public domain under CC0. UCSC distributes its NCBI-derived band annotations under its [download terms](https://hgdownload.soe.ucsc.edu/downloads.html). Assembly reports provide factual accessions and aliases.
- Icons, mark, ribbons, interval scales, screenshots and interface are original project assets. The private project grants no separate public reuse license for its original application or artwork. Supplied font files carry their own SIL OFL 1.1 terms. [DM Sans](src/fonts/DM-Sans-OFL.txt) · [Instrument Serif](src/fonts/Instrument-Serif-OFL.txt).
- Font inputs are Fontsource releases @fontsource-variable/dm-sans@5.2.8 and @fontsource/instrument-serif@5.2.8. Reacquire with npm pack for each package at that version. The app uses the Latin variable-weight normal DM Sans file and Latin 400 normal/italic Instrument Serif WOFF2 files from those packages. References contributed no copied imagery.
