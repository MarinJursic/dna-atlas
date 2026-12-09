# Comparative Chromosome Atlas

**Independent study · Interactive data visualization**

Pick two species, drag through a short stretch of DNA, and see where their letters match or differ. The atlas turns published genome alignments into a browser-based comparison you can explore one base at a time.

[![Two DNA helices turn, move together along an alignment and highlight the selected pair of bases.](Linked-strands.webp)](https://marinjursic.github.io/comparative-chromosome-atlas/)

[Open the live atlas](https://marinjursic.github.io/comparative-chromosome-atlas/) · [Watch the seven-second demo in 4K](https://github.com/MarinJursic/comparative-chromosome-atlas/releases/latest/download/Linked-strands.mp4)

**6 reference species · 15 pairings in two shared windows · 293 additional human–ape windows**. Each window contains 121 aligned DNA positions. [Window sources and coverage](../docs/SPECIES.md)

## Follow one difference

In the opening example, 120 of 121 letters match. Select **Next difference** to find a **T** in the human reference and a **C** at the aligned position in the bonobo reference. Both bases light up, and the card beside them shows their chromosome positions.

![The selected human and bonobo positions show T and C beside their chromosome coordinates.](Linked-strands-inspect.png)

## From a whole region to a single letter

The chromosome map shows where two regions correspond and when one runs in reverse. The linked helices let you inspect the same kind of correspondence at the level of individual bases. Vertical dragging moves through the alignment. Sideways dragging rotates the model. The species picker uses silhouettes to make the six references easy to find, and the Atoms view lets you look closer.

![The compact strand viewer shows the two species, their helices and the picker.](Linked-strands-mobile.png)

The strand viewer also runs offline from a single **608 kB HTML file**. [Download the offline viewer](https://github.com/MarinJursic/comparative-chromosome-atlas/releases/download/v2.11.1/Linked-DNA-strands.html)

## How we checked the matching model

A separate experiment used coordinates to rank candidate chromosome regions already supplied by an alignment. It compared a learned model with matching by length, on eight held-out human chromosomes.

| Test group | Correct first choice, model | By length |
| --- | ---: | ---: |
| Bonobo | 89 / 91 | 83 / 91 |
| Chimpanzee and gorilla | 180 / 202 | 171 / 202 |

The bonobo model swapped two regions on chromosome 10 that the length rule got right. Across the eight chromosomes, the average bonobo gain was 6.16 percentage points (paired sign-flip p = 0.25). The small sample limits how far the result can be generalized. [Methods and error analysis](../docs/STUDY.md)

[Source code](https://github.com/MarinJursic/comparative-chromosome-atlas) · [Data and visual credits](../docs/ATTRIBUTION.md)
