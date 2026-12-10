# DNA Atlas

[![Four ball-and-stick DNA helices from human, zebrafish, chicken and common frog.](outputs/DNA-Atlas-thumbnail.webp)](https://dna-atlas.vercel.app/outputs/DNA-Atlas-preview.mp4)

Compare a short stretch of DNA in two to four species and see where the letters match or differ. The thumbnail shows the **Atoms** view for human, zebrafish, chicken and common frog.

[Watch the 8-second preview](https://dna-atlas.vercel.app/outputs/DNA-Atlas-preview.mp4) · [Open the atlas](https://dna-atlas.vercel.app/)

## Compare up to four species

Open the species picker and choose **2**, **3**, or **4**. Drag up or down on any strand to move them all through the same published alignment. Drag sideways to rotate. Hover or tap a base to see the aligned letters and chromosome addresses together. **≠** jumps to a position where at least one of the selected species differs. [See four species side by side](outputs/Linked-strands-four.png)

Open **Alignment** beside the species menu to see the letters side by side. Select a column to move the helices there, or drag a helix and watch the strip follow. **≠** jumps to the next difference. **PAX6 gaps** shows a separate example for your chosen species while the helices stay on the current window. A dash marks a position with no aligned base for that species. Use **Copy link** to share the species and position. [Compare the human and frog rows](https://dna-atlas.vercel.app/?alignment=gap&species=human%2Cfrog&column=15)

Choose any two to four of the nine species in the 121-position **PAX6 (vertebrates)** and **SOX2 (vertebrates)** windows. Try human, zebrafish, chicken and common frog on human chromosome 3. All four share the same letter at **87 of 121 positions** in that SOX2 stretch. The two-species view also offers 293 human–ape windows. [Windows, assemblies and sources](docs/SPECIES.md)

In the original mammal windows, cat and dog share **119 of 121 letters (98.3%)** in **PAX6** and **121 of 121 (100%)** in **SOX2**. Each percentage describes the selected stretch.

In the opening window, **120 of 121 letters match**. Choose the **≠** button beside the picker. At human chromosome 4 position **46,900,004**, the letter is **T**. The aligned bonobo letter is **C**, read on the reverse strand of chromosome 3 at **80,937,731**.

[![Four aligned strands rotate in Atoms, switch to Spiral, move together and highlight a position where their letters differ.](outputs/DNA-Atlas-preview.webp)](https://dna-atlas.vercel.app/outputs/DNA-Atlas-preview.mp4)

In **Spiral**, adenine and guanine have two fused rings. Cytosine and thymine have one. The letters come from the reference genomes. The shapes use the 1BNA DNA crystal structure. All viewer windows work offline.

[Explore on Vercel](https://dna-atlas.vercel.app/) · [Download the offline viewer](https://github.com/MarinJursic/dna-atlas/releases/latest/download/Linked-DNA-strands.html) · [Full-resolution still](outputs/Linked-strands-desktop.png) · [Watch in 4K](https://github.com/MarinJursic/dna-atlas/releases/latest/download/Linked-strands.mp4)

## What is it for?

A researcher may know where a region sits in the human genome and want its address in another species. The offline research atlas ranks possible partners from an existing alignment map by their size, order and position. In its **Matches** view, open **Details** to read the two addresses or see where the model picked the wrong region.

[![A copper ribbon connects the human region on the left to the model’s bonobo match on the right, then twists between the same two endpoints.](outputs/Atlas-preview.webp)](https://github.com/MarinJursic/dna-atlas/releases/download/v2.2.2/Atlas-showcase.mp4)

The left arc is human chromosome 4. The right is bonobo chromosome 3. The ribbon reaches the region the model picked. The published map connects the same two places. Its twist shows that the DNA runs in opposite directions.

[Download the offline research atlas](https://github.com/MarinJursic/dna-atlas/releases/latest/download/Comparative-Chromosome-Atlas.html) · [Watch the 12-second loop](https://github.com/MarinJursic/dna-atlas/releases/download/v2.2.2/Atlas-showcase.mp4) · [English captions](outputs/Atlas-showcase.vtt)

## What did the model find?

Each human region had one published partner among the supplied ape regions. Both methods used each target once. The baseline matched regions by length. The model also learned from their order, position and neighbors.

| Test group | Human regions | Correct first choice, model | Correct first choice, length alone |
| --- | ---: | ---: | ---: |
| Bonobo | 91 | **89** | 83 |
| Chimpanzee and gorilla | 202 | **180** | 171 |

Both methods placed all 91 bonobo partners in their first three choices. The model’s two first-choice errors were a single swap on human chromosome 10. To see it, choose **Bonobo → chromosome 10 → region 06**, then switch between **Model** and **Published**.

Three of the eight bonobo test chromosomes improved and five tied. The average gain across chromosomes was **6.16 percentage points** (paired sign-flip p = 0.25). Eight chromosomes give limited evidence about how often that gain would repeat elsewhere.

## How it works

~~~text
Human intervals      Ape intervals
       |                   |
       +---------+---------+
                 |
       Compare length, position,
       order and neighboring spans
                 |
       Score each possible pair
                 |
       Assign one partner per region
                 |
       Compare with published pairs
~~~

The model trained on 129 published pairs from four human chromosomes. The eight test chromosomes were held out together across species. The task starts with intervals from an existing alignment atlas. [Frozen protocol](docs/PROTOCOL.md) · [Math, baselines and error analysis](docs/STUDY.md)

## Run it

Open the downloaded HTML in a browser. To run from source with Node 22 or later, use `npm start` and open the local address it prints. [Rebuild the data, tests and video](docs/REPRODUCE.md)

## Sources

- Yoo et al. describe the ape genome assemblies in [*Complete sequencing of ape genomes*, Nature (2025)](https://doi.org/10.1038/s41586-025-08816-3).
- The chromosome intervals come from the [UCSC T2T-Primates alignment release](https://cglgenomics.ucsc.edu/february-2024-t2t-apes/). The linear map uses [UCSC human chromosome bands](https://genome.ucsc.edu/cgi-bin/hgTrackUi?db=hs1&g=cytoBand).
- The vertebrate windows use the [VGP 577-way Cactus alignment](https://hgdownload.soe.ucsc.edu/hubs/VGP/vgp577way/bbi/GCA_944039275.1/vgp577way.html) and [Ensembl Compara 116](https://jun2026.archive.ensembl.org/info/genome/compara/multiple_genome_alignments.html).
- The displayed base letters come from the [UCSC sequence API](https://genome.ucsc.edu/goldenpath/help/api.html). The 3D geometry uses [PDB 1BNA](https://www.rcsb.org/structure/1BNA).
- [Data processing](docs/ATLAS.md) · [Credits and reuse terms](docs/ATTRIBUTION.md)
