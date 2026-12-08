# Frozen evaluation protocol · v2

Recorded before computing any new chromosome results. The historical v1 study and the post-hoc nearest-exact-length result (90/106 top one) motivated this study. Chromosomes 7 and 12 are development evidence. No confirmatory claim uses those chromosomes.

## Question and prediction

Does learned neighborhood geometry improve correspondence recovery beyond exact span length when both methods can use the same one-to-one catalog constraint? We expect context to help most where multiple candidate lengths are plausible. The primary comparison is joint learned geometry minus joint exact length, on the new bonobo panel. A zero or negative difference is a publishable result for this project.

## Fixed inputs and split

- Fit on the original 8-way Progressive Cactus human/chimpanzee and human/gorilla spans from human chromosomes 3, 6, 8 and 11. Use grouped leave-one-human-chromosome-out cross-validation on these four only.
- Score chromosomes 1, 4, 9, 10, 13, 16, 18 and 20 in both original ape comparisons (within-product transfer) and the 10-way Minigraph-Cactus hs1 versus mPanPan1.1 bonobo chain (cross-product, cross-species transfer). The latter uses a different alignment run from the same consortium and human reference. Species and pipeline shifts are confounded.
- Preserve the original homolog selection, 10 kb gap, minimum 100 kb span, human 30–80 Mb window and identical endpoint exclusions. Use all resulting catalogs with at least four distinct pairs. Report excluded groups and sizes. Each query sees all target intervals in its group. Label-independent coordinate sorting defines tie order.
- Model inputs come from separate single-axis catalogs. Exclude strand, pair/chain IDs, reference scores and explicit correspondences. Pair labels enter fitting and scoring only. The catalog is deliberately complete and bijective after filtering. This condition is an assumption, and the task remains atlas retrieval.

## Estimators and inference

1. Relative chromosome midpoint, absolute unrounded length difference and the historical trained ranker are independent-choice controls. For joint length decoding use squared length difference in Mb; sorting by length minimizes this cost.
2. Train a nonnegative linear cost with continuous log-length discrepancies, direct/reflected midpoint and rank discrepancies, orientation-invariant neighboring lengths and neighboring midpoint spacings. Use a regularized row-conditional softmax likelihood, analytic gradient and L-BFGS-B. Select L2 from 0.0001, 0.001, 0.01 and 0.1 by held-out training-chromosome mean negative log likelihood. Weight human chromosomes equally with equal species weight within chromosome. Refit on all training chromosomes.
3. Compare row-wise ranking with minimum-total-cost bipartite assignment. For each candidate, compute the extra total cost of forcing that match, using shortest alternating cycles in the assignment residual graph. Rank by this excess cost with the chosen optimum first in a tie. Verify against exhaustive enumeration on tiny synthetic catalogs.
4. Refit two ablations through the same cross-validation procedure: omit both neighborhood terms, and omit all length features including neighboring lengths. Report their joint and local retrieval.
5. Primary endpoint is absolute difference in top-one recovery, averaged equally over human chromosomes, on the bonobo transfer panel. Report exact two-sided sign-flip p under exchangeability of paired chromosome effects, leave-one-chromosome-out range, raw paired wins/losses, per-chromosome results and support. Other endpoints are descriptive: pooled top-one, top-three, MRR, both transfer panels, and the subset with at least two candidates within 5% of the human span length. Do not select weights, models or cutoffs on transfer results.

## Verification and release

Retain source digests, frozen settings, validation scores, parameters, per-query ranks and per-group effects. Check the analytic gradient, independent catalog ordering, assignment optimality, forced-edge costs, and exported UI values. Document negative results and domain limitations. Original coordinate data and method references are credited in the release.
