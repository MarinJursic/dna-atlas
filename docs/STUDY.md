# Recovering correspondence in a supplied alignment atlas

## Design

The input consists of separate human and ape interval lists for a known chromosome pair. Each query is compared with **every** target in its group. Pair labels provide training supervision and support evaluation. IDs, alignment score, chain, strand and published partner never enter the cost matrix. Changing the pairing while holding the two endpoint sets fixed leaves every feature unchanged. Biologically related alternatives can still count as errors when they differ from the published correspondence.

The original 8-way alignment covers chimpanzee and gorilla. The 10-way Minigraph-Cactus alignment supplies bonobo mPanPan1.1, GCA_028858825.2. Both share CHM13 v2.0 and the consortium release. The product README identifies the bonobo assembly. The two independent changes in species and alignment procedure confound their individual effects. Acquired 8 December 2026. [Published downloads](https://cglgenomics.ucsc.edu/february-2024-t2t-apes/) · [10-way product metadata](https://cgl.gi.ucsc.edu/data/cactus/t2t-apes/10-t2t-apes-mc-2023v2/10-t2t-apes-mc-2023v2.README.md) · [Source digests](../data/transfer-sources.json)

| Role | Human chromosomes | Eligible support |
| --- | --- | ---: |
| Fit and select penalties, 8-way | 3, 6, 8, 11 | 129 queries in 7 catalogs |
| Historical development evidence | 7, 12 | 106 queries in 4 catalogs |
| New 8-way chimpanzee and gorilla | 1, 4, 9, 10, 13, 16, 18, 20 | 202 queries in 14 catalogs |
| New 10-way bonobo | same 8 new chromosomes | 91 queries in 8 catalogs |

The fixed 30–80 Mb human window, 10 kb gap rule, 100 kb minimum spans and duplicated-endpoint exclusions follow the original extraction. Catalogs of fewer than four were excluded from v2 fitting and scoring. This removed training gorilla chr3 (3), transfer chimpanzee chr18 (2) and transfer gorilla chr20 (3). The historical model retained its original 132 training pairs. The eight preselected transfer chromosomes were never used in feature, penalty or split selection. [Frozen specification](PROTOCOL.md) · [Extraction](ATLAS.md)

## A convex metric-learning problem

Each axis is sorted by midpoint and then coordinates. For interval length L, relative chromosome midpoint p and normalized rank r = (index + ½)/n, form seven nonnegative discrepancies. These are continuous measurements from the two separate axes.

| Term | Cost feature |
| --- | --- |
| Span | log(1 + abs(log Lh − log La) / 0.01) |
| Midpoint and reflected midpoint | 5 abs(ph − pa) and 5 abs(ph + pa − 1) |
| Rank and reflected rank | 4 abs(rh − ra) and 4 abs(rh + ra − 1) |
| Neighbor spans | Mean absolute difference between the two sorted flanking log-length values on each axis |
| Neighbor spacings | Same operation on log(1 + absolute midpoint spacing / 100,000 bp) |

Each edge interval repeats itself at its missing flank. Sorting each pair of flank values makes these features invariant to exchanging left and right. Sorting discards which flank carried each pattern. A nonnegative weight vector defines cost Cᵢⱼ = wᵀxᵢⱼ. For each query, use a softmax over negative costs. Given the published partner yᵢ, minimize

~~~text
P(j | i) = exp(−Cᵢⱼ) / Σₖ exp(−Cᵢₖ)
J(w) = E[Cᵢᵧ + log Σⱼ exp(−Cᵢⱼ)] + λ ‖w‖² / 2,   w ≥ 0
∇J = E[xᵢᵧ − Σⱼ P(j | i) xᵢⱼ] + λw
∇²J = E[Cov(j ~ P(·|i))[xᵢⱼ]] + λI
~~~

The covariance is positive semidefinite. Positive λ makes the objective strongly convex, including on the feasible orthant. The expectation weights human chromosomes equally, then species equally within chromosome, then rows equally. Stable log-sum-exp and an analytic gradient drive bounded L-BFGS. Each ablation repeats four-fold leave-one-training-chromosome-out selection over λ in {0.0001, 0.001, 0.01, 0.1}. All three fits selected 0.01. The row-conditional training likelihood does not model a joint distribution over permutations. Soft neighbor selection has a related precedent in [Goldberger et al., Neighborhood Components Analysis](https://papers.neurips.cc/paper_files/paper/2004/hash/42fe880812925e520249e808937738d2-Abstract.html).

## Exact joint assignment and candidate ranks

Independent decoding chooses the minimum in each row. Joint decoding minimizes the sum of costs over permutations under the complete one-to-one catalog assumption. The exact-length joint control uses squared span differences in Mb. For sorted x ≤ x′ and y ≤ y′, the crossed matching costs an extra 2(x′ − x)(y′ − y) ≥ 0. Repeated uncrossing proves that pairing by sorted length is optimal. Absolute length difference gives the independent length rule. The implementation uses SciPy's modified Jonker–Volgenant solver for both joint cost matrices. [Kuhn, assignment problem](https://doi.org/10.1002/nav.3800020109) · [SciPy algorithm](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.linear_sum_assignment.html)

For a joint ranking, ask how much it costs to **require** each candidate. Take one optimum σ and index targets by their assigned row. Giving row i the target σ(k) displaces k, at incremental cost Dᵢₖ = Cᵢ,σ₍ₖ₎ − Cᵢ,σ₍ᵢ₎. A complete permutation decomposes into alternating cycles. Optimality of σ means every residual cycle has nonnegative cost. A forced edge i→k must be closed by a path k→i. Its minimum excess cost therefore equals Dᵢₖ + shortestDistance(k,i). Additional cycles cannot lower the total. Floyd–Warshall gives every path distance in O(n³) time and O(n²) memory after assignment. This yields exact forced-edge rankings without solving a new assignment for every edge. Excess cost is measured in model-cost units and has no probability interpretation.

Independent ties follow midpoint/coordinate order. For joint ties the solver-selected optimum gets precedence, followed by coordinate order at equal excess cost. Joint ranking costs are compared to nine decimal places so algebraically equal cycle sums retain stable tie order across numerical platforms. Tiny floating negatives are clamped after a tolerance check. The tests compare every forced edge against all permutations up to size six, including tied and negative costs, and separately test the sorted-length theorem, invariance to row/column cost offsets and finite-difference gradients.

## Evidence and uncertainty

| Method | Bonobo top 1 / top 3 (n=91) | Chimp + gorilla top 1 / top 3 (n=202) |
| --- | ---: | ---: |
| Relative position | 31 / 53 | 31 / 72 |
| Historical trained model | 82 / 91 | 145 / 173 |
| Independent exact length | 83 / 91 | 175 / 200 |
| Independent learned geometry | 86 / 91 | 173 / 199 |
| Joint exact length | 83 / 91 | 171 / 197 |
| Joint learned geometry | 89 / 91 | 180 / 201 |
| Joint, omit both neighborhood terms | 85 / 91 | 180 / 198 |
| Joint, omit all lengths | 73 / 86 | 114 / 135 |

On bonobo, 8 queries improved at rank one and 2 regressed against the joint length control. In the predeclared similar-length subset, learned joint recovered 24/24 compared with 19/24 for joint length. The corresponding values in chimpanzee and gorilla were 56/70 and 48/70. These subset and ablation results are descriptive. Removing neighborhood terms left pooled top-one recovery unchanged in the latter panel. Exact independent length beat the independent learned model there.

The primary estimand is the mean within-chromosome difference in top-one recovery, giving each chromosome equal weight. The differences in percentage points on chromosomes 1, 4, 9, 10, 13, 16, 18 and 20 were 0, +14.29, 0, +10.00, 0, 0, 0 and +25.00. The mean is **+6.16 pp**. Enumerating all 256 sign assignments gave 64 absolute differences at least as large as observed and a two-sided **p = 0.25**. This calculation assumes joint invariance to chromosome-level sign flips under the null. The chromosomes were deliberately selected, and the shared reference limits independence. Omitting each chromosome in turn gives **+3.47 to +7.04 pp**. This sensitivity range is distinct from a confidence interval. Pooled query counts alone would overstate the number of independent observations.

### One exchange accounts for both bonobo errors

On human chr10, the model exchanged TB0033 and TB0034. Their human spans are 217,495 and 201,728 bp. Their published bonobo spans are 229,057 and 222,006 bp, respectively, and their midpoints are about 4.27 Mb apart. One published chain runs forward and the other runs in reverse. The joint length control recovered both. Both true partners ranked second under the learned geometry. Forcing either published edge raised the optimal cost by 0.709. Strand was withheld from the model. The observed exchange documents a reverse-oriented example. Repeat involvement or an evolutionary cause would require separate evidence.

## Reading the artifacts

- [study.json](../data/study.json) contains the ordered method names, each ablation’s weights and fold losses, eligible group summaries, exclusions and primary effects. Top-one/top-three fields are counts. MRR averages reciprocal published rank.
- [predictions.json](../data/predictions.json) stores every scored query. The ranks array uses the method order in study.json. The id is also the ID of the published partner. learned and exact refer to the joint top-one choices. goldRegret is the learned model’s minimum excess cost for forcing the published edge.
- [transfer.json](../data/transfer.json) includes all 298 derived records before the minimum-catalog cutoff. Each record links both forward-axis coordinate intervals to its source accession, strand, chain and segment. The UI displays only queries in the 293 eligible records.
- [Matching code](../scripts/matching.py) implements the objective, grouped fitting and decoding. [Scoring code](../scripts/study.py) implements the primary contrast and exports. The [test suite](../tests/test_matching.py) includes numerical oracles and label-permutation checks.

Perfectly paired input lists impose a strong constraint. Fragmentation, missing targets, many-to-many correspondence and alignment-derived length agreement can substantially change the problem. Biological discovery, genome-wide mapping, individual-level performance, and generalization to independently curated catalogs remain open.
