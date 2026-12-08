# Human–Ape Chromosome Atlas

Which ape region matches a selected human chromosome region? Each side of the circle is a coordinate scale. The ribbons show the model’s choices. Switching to the published pairings reveals where they agree, where they differ and where an interval runs in reverse.

[![A human-to-bonobo ribbon twisting between two fixed regions](Atlas-preview.webp)](Atlas-showcase.mp4)

## What can a match tell us?

A gene on human chromosome 1 helps the eye regain sensitivity in dim light. The model found the published bonobo region containing the corresponding stretch. A 42-second film moves from a human eye to the two chromosome maps. [Watch the narrated example](Sight-explainer.mp4) · [See the illustrated plate](Sight-explained.png) · [Sources](../docs/SIGHT.md)

## Why compare against length?

The first model found 79 of 106 published partners on two held-out chromosomes. Matching by exact length found 90. That result set the question for the next experiment. Would order and neighboring regions help when both methods already knew the lengths?

## What changed?

The new model learned from 129 region pairs on four human chromosomes. It scored every candidate in each test group, then assigned each target to one human region. The test used eight fresh human chromosomes and included a separate bonobo alignment.

| First-choice matches | Model | Length alone |
| --- | ---: | ---: |
| Bonobo | 89 / 91 | 83 / 91 |
| Chimpanzee and gorilla | 180 / 202 | 171 / 202 |

The two bonobo misses were one swap on human chromosome 10. The length rule got both right. Across chromosomes the average bonobo gain was 6.16 percentage points, with p = 0.25. The small sample limits how far that result can be generalized.

[Explore the atlas](Comparative-Chromosome-Atlas.html) · [Watch the film](Atlas-showcase.mp4) · [Study methods](../docs/STUDY.md) · [Published alignments](https://cglgenomics.ucsc.edu/february-2024-t2t-apes/)
