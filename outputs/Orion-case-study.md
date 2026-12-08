# Comparative Chromosome Atlas

A research tool for exploring how chromosome regions correspond across human and great ape genomes. Linked tracks show where each published region maps and whether its orientation reverses. A companion experiment asks how much a model can recover from coordinates alone.

![Chromosome atlas showing three independently scaled tracks](Atlas-desktop.png)

## The question changed after the first experiment

A six-feature ranker recovered 79 of 106 published partners on two held-out human chromosomes. An exact-length rule recovered 90. Alignment blocks often have similar lengths on both sides, so the stronger comparison was whether neighboring intervals could help when both methods already had precise length information.

## From independent candidates to a joint assignment

The follow-up protocol fixed the features, baselines, eight new human chromosomes and statistical comparison before scoring. A nonnegative metric learned from four training chromosomes scored every human–ape interval pair. An assignment solver then gave each target to one query. To inspect any candidate, the tool computes how much the whole catalog’s minimum cost would rise if that match were required.

![Transfer results and an inspectable bonobo miss](Atlas-transfer-study.png)

## What held up

On the separate bonobo alignment, the learned assignment recovered **89 of 91** partners at rank one, compared with **83 of 91** for exact-length assignment. Both methods recovered all 91 in the top three. Three of eight chromosomes improved and five tied. The chromosome-weighted gain was **6.16 percentage points**, with a two-sided paired sign-flip p-value of **0.25**. The project found a gain in this sample with limited evidence for a general advantage.

The inspector exposes the model’s two bonobo misses. They form one swap on human chromosome 10 involving a forward and a reverse published mapping. Exact-length assignment recovered both. The atlas lets a reviewer trace that aggregate error back to intervals, orientations and source chain records.

The result applies to ranking blocks in a supplied, complete alignment atlas. Every eligible query has one published partner. The interface and experiment use public coordinates and derived geometric measurements.

[Offline atlas](Comparative-Chromosome-Atlas.html) · [Frozen protocol and versioned research code](https://github.com/MarinJursic/comparative-chromosome-atlas/tree/v2.0.0) · [Published alignment data](https://cglgenomics.ucsc.edu/february-2024-t2t-apes/)
