# Human–Ape Chromosome Atlas

Pick a stretch of human DNA and see which region in a bonobo, chimpanzee or gorilla the model thinks matches it. The model compares the size, order and position of regions from existing genome maps. Switch to **Published** to check its choice, then open **Details** for the two locations.

[![Watch the atlas in use. The walkthrough follows a human region to its bonobo match, switches to the published map and opens the coordinates.](outputs/Atlas-walkthrough.webp)](https://github.com/MarinJursic/human-ape-chromosome-atlas/releases/download/v2.2.1/Atlas-walkthrough.mp4)

[Download the 30-second narrated walkthrough](https://github.com/MarinJursic/human-ape-chromosome-atlas/releases/download/v2.2.1/Atlas-walkthrough.mp4) · [Download the offline atlas](https://github.com/MarinJursic/human-ape-chromosome-atlas/releases/latest/download/Comparative-Chromosome-Atlas.html)

## Why would someone use it?

Imagine studying **RPE65**, a human gene involved in seeing in dim light. You know its location in the human genome. Where should you look in a bonobo?

The model has five bonobo regions to choose from. Its first choice agrees with the published map. A simple length comparison also gets this example right. The ribbon twists because the two stretches run in opposite directions. The two chromosome addresses give a researcher a starting point for comparing the DNA. Measuring eyesight requires a separate experiment.

[See how RPE65 helps the eye](https://medlineplus.gov/genetics/gene/rpe65/) · [Watch the illustrated explanation](outputs/Sight-explainer.mp4) · [Check the coordinates and sources](docs/SIGHT.md)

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
