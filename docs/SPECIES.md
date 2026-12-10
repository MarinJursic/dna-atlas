# Nine species in the strand viewer

Choose two, three, or four strands in the picker, then choose each species by its silhouette. **98.3%** means two references have the same letter at 119 of the 121 called positions. In the PAX6 window this is the result for cat and dog. In a group, the match count requires the same called letter in every selected species. The difference control visits columns with different called letters.

## Where the windows come from

The **PAX6 (vertebrates)** and **SOX2 (vertebrates)** options each contain 121 consecutive aligned positions across all nine species. Eight rows come from the VGP 577-way Cactus alignment anchored on GRCh38. The cat row comes from Ensembl Compara 116. The build joins it through the same 121 human reference positions and checks that every human letter agrees across the two sources. Comparisons with cat use this shared human anchor. [UCSC VGP track](https://hgdownload.soe.ucsc.edu/hubs/VGP/vgp577way/bbi/GCA_944039275.1/vgp577way.html) · [Formenti et al., VGP Phase I preprint](https://doi.org/10.64898/2026.06.24.732306)

The alignment strip also includes **PAX6 gaps**, a separate human-anchored example from the same Cactus block. Human GRCh38 chr11:31,801,780–31,801,818 spans 39 reference bases and 41 alignment columns. The eight Cactus rows and the Ensembl cat row support the same nine species as the viewer. For the cat, the verified human–cat alignment is ungapped over the 39 human bases, so the two intervening columns without a human base also have no cat base. The linear view shows the selected species in order and skips columns that have no base in the selection. At human position 31,801,792 the frog has a gap and no coordinate in that column. [Open the human–frog comparison](https://dna-atlas.vercel.app/?alignment=gap&species=human%2Cfrog&column=15)

| Vertebrate window | Human interval (GRCh38, one-based inclusive) | Human × zebrafish | Human × chicken | Human × frog | All four |
| --- | --- | ---: | ---: | ---: | ---: |
| PAX6 | chr11 · 31,801,585–31,801,705 | 100/121 | 109/121 | 100/121 | 84/121 |
| SOX2 | chr3 · 181,712,520–181,712,640 | 102/121 | 106/121 | 97/121 | 87/121 |

| Species | Assembly in the vertebrate windows |
| --- | --- |
| Human | GRCh38 (hg38) |
| Chimpanzee | GCF_028858775.2 |
| Bonobo | GCF_029289425.2 |
| Gorilla | GCF_029281585.2 |
| Cat | F.catus_Fca126_mat1.0 |
| Dog | GCF_011100685.1 |
| Zebrafish (*Danio rerio*) | GCA_944039275.1 |
| Chicken (*Gallus gallus*) | GCF_016700215.2 |
| European common frog (*Rana temporaria*) | GCF_905171775.1 |

### Mammal windows

The picker includes two gap-free stretches in the human PAX6 and SOX2 gene intervals. Both are from Ensembl Compara release 116, in its EPO-Extended alignment of 92 eutherian mammals. Each stretch contains the same 121 aligned positions for all six displayed species. This gives 15 distinct species pairs per stretch. These are selected examples in conserved gene regions. Genome-wide identity and trait differences would require different studies. The human–ape chromosome-ranking experiment uses its original coordinate-only inputs. [Ensembl multiple alignments](https://www.ensembl.org/info/genome/compara/multiple_genome_alignments.html) · [Ensembl data terms](https://www.ensembl.org/info/about/legal/disclaimer.html)

| Window | Human reference interval (GRCh38, one-based inclusive) | Cat × dog | Human × dog | Chimpanzee × bonobo |
| --- | --- | ---: | ---: | ---: |
| PAX6 | chr11 · 31,801,527–31,801,647 | 119/121 | 115/121 | 120/121 |
| SOX2 | chr3 · 181,712,844–181,712,964 | 121/121 | 119/121 | 121/121 |

The 293 human–ape chain windows are also available in either order. These use CHM13 and the T2T ape assemblies. The two Ensembl windows use these references.

| Species | Ensembl assembly |
| --- | --- |
| Human | GRCh38 |
| Chimpanzee | Pan_tro_3.0 |
| Bonobo | panpan1.1 |
| Gorilla | gorGor4 |
| Cat | F.catus_Fca126_mat1.0 |
| Dog | ROS_Cfam_1.0 |

## Reproduce the comparison

~~~sh
npm install --prefix work/vertebrates --no-audit --no-fund @gmod/bbi@9.3.1 generic-filehandle2@2.2.0
python3 scripts/vertebrate_windows.py
~~~

The vertebrate build uses HTTP byte ranges on the GRCh38 bigMaf and verifies the 18 ungapped rows and all nine PAX6 example rows against the UCSC or Ensembl assembly sequence endpoint. The UCSC GenArk `chromAlias.txt` tables supply the display chromosome names. The catalog records assembly revisions, original chromosome accessions for the Cactus rows and the exact cat alignment requests. The source responses stay in ignored `work/`. The verified SHA-256 of `data/vertebrate-windows.json` is `47307aa12cf72824ac841603c92fdad88cd777b8daef40f1f7b2126e28f2fbb0`. [VGP data-use policies](https://vertebrategenomesproject.org/data-use-policies) · [UCSC download terms](https://hgdownload.soe.ucsc.edu/downloads.html) · [Ensembl data terms](https://www.ensembl.org/info/about/legal/disclaimer.html)

Run `python3 scripts/species_windows.py` from the repository root. The script requests each fixed interval from the Compara REST API, selects one row per species and removes columns where all six rows have gaps. It requires exactly 121 ungapped columns. It separately reads each of the 12 reference intervals and checks every letter, assembly coordinate and strand conversion before writing the display catalog. Raw replies stay in ignored `work/ensembl-116/`. The catalog includes the exact alignment request for each locus. [Alignment endpoint](https://rest.ensembl.org/documentation/info/genomic_alignment_region) · [Reference sequence endpoint](https://rest.ensembl.org/documentation/info/sequence_region)

Each stored start is zero-based. On-screen positions are one-based. The first helix supplies the reading direction. The viewer reverse-complements each other reference whose orientation differs and shows its original assembly address. Changing the first species within the same window keeps the displayed alignment column. Counts use columns where all selected references have a called A, C, G, or T. Groups of three or four use the shared windows that cover all their selected species.

The current catalogs contain the four standard DNA letters plus dashes in the gap example. Reference files can also use ambiguity letters such as N (any base) or R (A or G). The viewer treats such letters as unresolved for the match count. A gap has no genomic address in that row. [IUPAC nucleotide symbols](https://iubmb.qmul.ac.uk/misc/naseq.html)

## Illustration and color credits

The species picker uses nine PhyloPic silhouettes. The images retain their original shapes and are scaled to fit. Attribution is also embedded in the SVGs.

| Silhouette | Credit | Terms |
| --- | --- | --- |
| [Human](https://www.phylopic.org/images/41b127f6-0824-4594-a941-5ff571f32378) | T. Michael Keesey | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Chimpanzee](https://www.phylopic.org/images/2f7da8c8-897a-445e-b003-b3955ad08850) | T. Michael Keesey (vectorization) and Tony Hisgett (photography) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| [Bonobo](https://www.phylopic.org/images/f06b4dd0-094e-4f37-9105-25fdb4eb1b02) | T. Michael Keesey | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Gorilla](https://www.phylopic.org/images/d9af529d-e426-4c7a-922a-562d57a7872e) | T. Michael Keesey (after Colin M. L. Burnett) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Cat](https://www.phylopic.org/images/e9f41f59-d708-47aa-a705-ba9b8826ebc6) | Steven Traver | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Dog](https://www.phylopic.org/images/4d83a0cd-cf06-4a32-9a5a-0a6b644158c1) | David Orr | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Zebrafish](https://www.phylopic.org/images/90ab7ff7-3554-4840-bf42-57c6379d1700) | Olivia Fitch | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Chicken](https://www.phylopic.org/images/f16a316c-6580-4cc0-b6b5-fd2e895ba225) | Arcadia Science | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| [Common frog](https://www.phylopic.org/images/e73c5c1c-7727-4687-bf0b-3957343edfc3) | Beth Reinke | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |

Spiral uses four muted colors for the reference bases. Atoms uses a separate element palette following the CPK convention, with gray carbon, blue nitrogen, red oxygen and orange phosphorus. The color key changes with the representation. The continuous ribbon and base rings take their cue from molecular cartoons. Hover keeps the picked feature and its aligned counterpart in color. Sora headings and Manrope controls follow Cortex's type choices. Both fonts are bundled under the SIL Open Font License. [Jmol element colors](https://jmol.sourceforge.net/jscolors/) · [ChimeraX nucleotide representations](https://www.cgl.ucsf.edu/chimerax/docs/user/commands/nucleotides.html) · [Cortex typography](https://github.com/MarinJursic/Cortex/blob/392832255d8cd2e45b60af6e0a6e09c63dc383ac/app/layout.tsx) · [Sora license](../src/fonts/Sora-OFL.txt) · [Manrope license](../src/fonts/Manrope-OFL.txt)
