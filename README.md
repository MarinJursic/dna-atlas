# Human–Ape Chromosome Atlas

Pick a human chromosome region and see which ape region the model pairs it with. Switch from **Model** to **Published** to compare the two. A twist in the published ribbon shows where a region runs in reverse.

[![Silent recording of chromosome ribbons changing as a region is selected, enlarged and compared with its published partner](outputs/Atlas-preview.webp)](outputs/Atlas-showcase.mp4)

[Open the 12-second video](outputs/Atlas-showcase.mp4) · [Download the offline atlas](https://github.com/MarinJursic/human-ape-chromosome-atlas/releases/latest/download/Comparative-Chromosome-Atlas.html)

## What does a match tell us about sight?

Step into a dark room and your eyes take time to adjust. A protein called RPE65 helps cells at the back of your eye recycle a material needed to sense light again. Its gene sits on human chromosome 1. Where should a researcher look for the matching stretch in a bonobo?

[![Seeing in dim light. An eye cutaway beside a diagram of the matching human and bonobo regions.](outputs/Sight-explained.png)](outputs/Sight-explainer.mp4)

The model picked the published bonobo region from five candidates. The alignment then lets us trace the human gene’s location into that region, in reverse. This gives a researcher a place to compare. How well either species sees is a separate question.

[Watch the 42-second narrated film](outputs/Sight-explainer.mp4) · [Open the illustrated still](outputs/Sight-explained.png) · [Gene function and coordinate sources](docs/SIGHT.md)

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
- [Data processing](docs/ATLAS.md) · [Credits and reuse terms](docs/ATTRIBUTION.md)
