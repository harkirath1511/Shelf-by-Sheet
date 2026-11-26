# GDRR paper reproduction specification

Gardeyn and Wauters, *A Goal-Driven Ruin and Recreate Heuristic for the 2D Variable-Sized Bin Packing Problem with Guillotine Constraints*, EJOR 301(2), 432–444 (2022). Section, equation, algorithm, figure, table, and page references below refer to the 24-page local preprint, arXiv:2508.19306v1. The preprint contains §§1–6, Algorithms 1–3, Eqs. (1)–(4), Figs. 1–8, Tables 1–5, and one implementation footnote. The references run to the last page. There is no appendix or embedded attachment. §5 and §5.5 identify a separate online supplement containing benchmark solutions. The publisher returned HTTP 403 and the supplement could not be verified. [Local preprint](paper/paper.pdf) · [arXiv version record](https://arxiv.org/abs/2508.19306v1) · [Journal article](https://doi.org/10.1016/j.ejor.2021.11.031)

## 1. Central contribution

- GDRR is a stochastic local-search heuristic for packing all demanded rectangles into the minimum total bin area under edge-to-edge guillotine cuts. It covers identical and heterogeneous bins, each with fixed orientation or optional 90° item rotation. (Abstract, §1, Fig. 1)
- Each bin is represented by a cut tree with alternating vertical and horizontal structure levels and item or leftover leaves. The induced partition enforces guillotine feasibility and non-overlap. (§3, Fig. 2)
- The search seeks a complete packing under a strict area limit. Each newly found complete packing under that limit becomes the incumbent and tightens the limit to its bin area. A ruined version of that packing seeds the next search. (§4.1, Fig. 4, Algorithm 3 lines 14–18)
- Ruin can remove an item, an entire subtree, or a whole bin. Random selection lets a single move release anywhere from one item to a whole pattern and creates contiguous space for reinsertion. (§4.2, Fig. 5, Algorithm 1)
- Recreate gives each excluded item one chance per pass, starting with the most restricted. Insertion generally minimizes the loss in the sum of powered leftover areas. Blinks occasionally skip better placements. (§4.3, Algorithm 2, Eqs. (1)–(3), Fig. 6)
- Local search prioritizes lower excluded area, breaks ties with higher leftover value, and uses Late-Acceptance Hill-Climbing (LAHC) with a history counter that advances only on acceptance. (§4.4, Eq. (4), Algorithm 3 lines 2–13)
- Independent workers exchange the shared bound through a global incumbent, retaining their own layouts and search histories. The paper benchmarks solution quality across the four variants and measures how quality changes with thread count and runtime. (§4.5, §§5.2–5.7, Tables 1–5, Figs. 7–8)

## 2. Required modules and data contracts

`N` is the total number of demanded item copies, `P` the number of part types if stored with quantities, `B` the number of bin types, `M` the number of open patterns, `U` the number of excluded copies, `F` the total number of leftover leaves, `K` the insertion-option count for one item, and `Lh` the history length. Shapes below describe scalar, fixed-width record, or variable-length collection interfaces. Tensors, batching and framework dtypes do not apply to this algorithm.

Dimensions and computed areas are nonnegative numeric quantities. Physical input sides are positive for the benchmark domain. Counts and indices are integers, insertion option ranks start at 1, and the LAHC array is indexed from 0. A bin can have a finite stock count or an unlimited supply where the instance allows it. The area limit also admits `+∞`. `α`, `β`, leftover values and utilization are real scalars. The paper does not prescribe machine types. The linked Rust release uses `u64` dimensions and areas, `usize` quantities, `f64` leftover values and `α`, and `f32` for `β`. These widths describe the reference release and leave the local implementation language and widths open. (§§3–4.4, §5.4) [Input types](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/io/json_format.rs#L28-L48) · [Cost types](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/core/cost.rs#L4-L10) · [Config types](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/config.rs#L3-L19)

| Module | Inputs and shapes | Outputs and shapes | Paper evidence |
| --- | --- | --- | --- |
| Instance and inventory adapter | Instance records, item dimensions `[P,2]` and demands `[P]` or per-copy dimensions `[N,2]`, bin dimensions `[B,2]` and stock `[B]` where given, rotation flag `bool` | `Instance`, item identities or quantities preserving all `N` copies, bin type catalog and available stock | §1, §3, Algorithm 2 lines 8–12, §5, §5.4 |
| Cut tree and solution state | One bin identity and dimension pair per pattern. Node records hold a dimension pair, tag `Item / Leftover / Structure`, item identity for item leaves, `H / V` for structure, and a variable-length child list | Pattern forest `C[M]` and excluded items `E[U]`. Derived outputs include scalar open area, `is_complete: bool`, and leftover references `[F]` | §3, Fig. 2, Algorithms 1–3 |
| Cut geometry and feasibility checks | Item and leftover dimension pairs, rotation and split direction, or full tree and input instance | Fit `bool`, replacement cut subtree and zero to two residual rectangles per placement, or validation of coverage, demand, rotation and guillotine invariants | §1, §3, §§4.2–4.3.1, Figs. 1–2, 5–6 |
| Node removal and inventory restoration | One pattern, item/structure node handle | Modified or released pattern, removed item identities `[R]`, and stock change if the bin is released | §4.2, Algorithm 1 lines 6–13, Fig. 5 |
| Ruin controller | Current `Solution`, scalar limit and `μ: int`, random state | Ruined `Solution` with updated `C` and `E` | §4.2, Algorithm 1 |
| Option enumeration, lookup and restriction | Working solution, untried item identities `[U_remaining]`, rotation flag | Ragged option counts/lists indexed by item and current leftover. `Option` identifies bin/tree, target leaf, item, rotation, cut direction and implied cuts. Up to `2F` oriented or `4F` rotatable options per item in existing patterns. A cache is the footnote's efficiency technique | §4.3, footnote 1 p. 10, §4.3.1, Fig. 6 |
| Bin opening | Bin catalog and availability, current open area and limit, random state | Optional fresh bin pattern and updated current area and availability | §4.1, Algorithm 2 lines 7–12, §5.4 |
| Leftover valuation and insertion | One leftover or one option, `α: real`, and the target pattern when applying the option | `value: real`, `cost: real`, or updated pattern and removed-from-excluded item identity | §4.3.1, Eqs. (1)–(2), Algorithm 2 lines 13–18 |
| Blink selection | `[K]` options with real costs, `β: real`, random state | One selected option when `K>0`. Rank is an integer in the ordered finite list | §4.3.2, Eq. (3), Algorithm 2 line 14 |
| Recreate controller | Ruined `Solution`, instance/inventory, area limit, `α`, `β`, random state | Recreated `Solution`, with a potentially nonempty `E` | §4.3, Algorithm 2 |
| Quality comparator | Two `Solution` values or `(excluded_area, leftover_value)` scalar pairs | Comparison `-1`, `0`, or `1` | §4.4.1, Eq. (4) |
| LAHC | Candidate and current quality, history `[Lh]` of solution qualities or immutable snapshots, accepted-move index | Acceptance `bool`, updated current state, history and accepted-move index | §4.4.2, Algorithm 3 lines 2–13 |
| Goal search and termination | Instance, starting `Solution`, scalar area limit, `Lh`, `μ`, `α`, `β`, optional incumbent, random state and time budget | Best complete `Solution` if found | §4, Fig. 3, §4.1, Algorithm 3, §5 |
| Multithread coordinator | Worker count `int`, immutable instance/config, shared limit and deadline, worker reports | Global best complete `Solution` and updated shared limit. Each worker owns its own mutable state | §4.5, §5.6, Fig. 7 |
| Benchmark runner and reporting | Instance manifest and variant labels, solver config, complete result per instance, baseline table values | Per-instance bin count and area/utilization, grouped totals/averages, and sweep curves. Carry class, item count, stock, and run metadata | §§5.1–5.7, Tables 1–5, Figs. 7–8 |

These are logical responsibilities. Physical filenames, classes, memory layout, and the public call signature are implementation decisions. Preserve the multiplicity of identical physical items. The set notation `E` refers to demanded copies or equivalent quantity bookkeeping. A solution is geometrically valid when its placed items are inside their bins, axis-aligned, nonoverlapping, and recursively separable by guillotine cuts. It is complete when `E` is empty. (§1, §3, Algorithms 1–3)

## 3. Equations and objectives

The optimization objective over complete solutions is minimum total area of opened bins. With identical bins this is minimum bin count. Within an area goal, LAHC compares excluded area first and leftover value second. Insertion uses the change in leftover value locally. GDRR has no learned loss, gradient update, regularizer, or training objective. (§§1, 4.1, 4.3.1, 4.4.1)

```text
# §1, §3, §4.1, Algorithm 3 lines 14–17
area(rectangle) = rectangle.width * rectangle.height
used_area(S) = sum(area(pattern.bin) for pattern in S.C)
is_complete(S) = (size(S.E) == 0)
next_limit = used_area(new_complete_incumbent)

# Algorithm 2 lines 8–10, strict area budget
remaining_area = area_limit - used_area(S)
area_eligible(bin) = area(bin) < remaining_area

# Eq. (2), also used by Eq. (4)
leftover_value(node, alpha) = area(node) ** alpha

# Eq. (1), minimize over insertion options before applying blinks
insertion_cost(option, alpha) = leftover_value(option.consumed_leaf, alpha)
                               - sum(leftover_value(n, alpha)
                                     for n in option.created_leftovers)

# Eq. (3), rank 1 is the lowest-cost option
nominal_rank_probability(r, beta) = (1 - beta) * beta ** (r - 1)

# Eq. (4), also equivalent to comparing (excluded_area, -total_leftover_value)
excluded_area(S) = sum(area(item) for item in S.E)
total_leftover_value(S, alpha) = sum(leftover_value(n, alpha)
                                    for n in all_leftover_leaves(S.C))
compare(S1, S2):
    if excluded_area(S1) < excluded_area(S2): return -1
    if excluded_area(S1) > excluded_area(S2): return  1
    if total_leftover_value(S1) > total_leftover_value(S2): return -1
    if total_leftover_value(S1) < total_leftover_value(S2): return  1
    return 0

# §5.4, unnumbered evaluation equation for complete solutions
utilization_pct(S) = 100 * sum(area(item) for item in demand) / used_area(S)

# Algorithm 1 lines 3–4, for positive integer mu
requested_removals = uniform_integer_inclusive(1, 2 * mu - 1)
keep_ruining = (requested_removals > 0 or used_area(S) >= area_limit)

# Algorithm 3 lines 8–13
v = accepted_moves mod Lh
accept = (compare(candidate, history[v]) <= 0 or compare(candidate, current) <= 0)
improve_slot = (compare(candidate, history[v]) < 0)  # evaluated for accepted moves
```

Figure 6 is an arithmetic check independent of the tuned exponent. A `4 × 3` free leaf and a `1 × 2` item with possible rotation generate residual area pairs `(6,4)`, `(9,1)`, `(8,2)`, `(6,4)`. The figure prints `92, 62, 74, 92` for (a)–(d). With `α=2`, Eqs. (1)–(2) give `92, 62, 76, 92` because `12² − (8² + 2²) = 76` in (c). The solver should follow the equations. Option (b) remains best before blinks. (§4.3.1, Eqs. (1)–(2), Fig. 6 p. 11)

Eq. (3) has infinite rank support. For a finite set of `K` options, blinking each rank in order leaves probability `β^K` that all are skipped. The public Rust rank selector returns the last option in this case. With that rule, ranks `1` through `K-1` retain Eq. (3), rank `K` receives `β^(K-1)`, and a single candidate is always selected. A sort-free implementation can independently blink each candidate and choose the best unblinked candidate, falling back to the last-ranked option. This is distributionally equivalent for a fixed rank order. Equal-cost rank order remains open. (§4.3.2, Eq. (3), Algorithm 2 line 14) [Rust rank selector](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/util/blink.rs#L27-L35)

```text
# Rank-order formulation for K > 0, with the public Rust fallback.
select_by_cost_with_blinks(options, alpha, beta):
    ranked = rank_by_increasing_insertion_cost(options, alpha)
    for option in ranked:
        if uniform_real_0_to_1() >= beta:
            return option
    return ranked.last
```

## 4. Architecture and execution order

### Cut tree and insertion geometry

A cut tree represents a partition of one bin. A `V` node splits its rectangle into children with the same height and widths summing to its width. An `H` node splits into children with the same width and heights summing to its height. These identities follow from the edge-to-edge cuts in §1 and §3, Figs. 1–2. The tree contains relative placement and requires no stored absolute coordinates. The cut orientation alternates down structure levels. §3 says that a depth bound can model a stage limit and gives no bound for the benchmark search.

For each permitted orientation, take `(w,h)` as the item's dimensions and `(W,H)` as the leftover's dimensions. Fixed orientation considers only `(w,h)`. Rotation admits `(h,w)` as a second candidate orientation. For each fit `w <= W and h <= H`, first-cut direction determines the two candidate partitions illustrated in Fig. 6. The item is shown against one corner. (§4.3.1, Fig. 6)

```text
if first_cut == H:
    # Cut a strip of height h, then split it vertically.
    residual_rectangles = [(W, H-h), (W-w, h)]
if first_cut == V:
    # Cut a strip of width w, then split it horizontally.
    residual_rectangles = [(W-w, H), (w, H-h)]
```

These are geometric partitions. In the tree, reuse the parent level for a same-direction cut or insert an alternating structure node when the direction changes. In a blank bin, the first real cut can take either direction. A proposed representation drops zero-sized residuals and cuts that do not split the rectangle. Whether degenerate choices retain multiple sampling entries is a separate decision. See the ambiguity table for tree normalization and duplicate-option policy. (§3, §4.3.1, Fig. 6)

### Ruin (Algorithm 1, §4.2)

```text
S = snapshot(current)
n_left = 0 if mu == 0 else uniform_integer_inclusive(1, 2*mu - 1)
while n_left > 0 or used_area(S) >= limit:
    if no removable choice exists: break  # missing edge case, see ambiguity table
    pattern = uniform_choice(S.C)
    node = uniform_choice(item_nodes_and_structure_nodes(pattern))
    removed_items = item_copies_in_subtree(node)  # includes node if it is an item
    replacement = remove_subtree_and_restore_space(pattern, node)
    replace_pattern_or_release_bin(S, pattern, replacement)
    S.E = S.E union removed_items
    n_left -= 1
return S
```

Choose the pattern uniformly first and choose the removable node within that pattern. Leftover leaves are never direct targets. An item or structure removal releases its full rectangle. Fig. 5 shows enlarging an existing leftover for an item removal, freeing the region of a deleted structure subtree, and removing the whole pattern when the root is selected. When a bin is released its area is removed from the running total and its unit becomes available again if stock is finite. The routine must preserve other items when consolidating empty sibling strips. The `μ=0` branch implements Algorithm 3's bound-only ruin call, whose literal random range in Algorithm 1 is empty. (§4.2, Fig. 5, Algorithm 1 lines 3–13, Algorithm 3 line 17)

### Recreate (Algorithm 2, §§4.3–4.3.2)

```text
S = snapshot(ruined)
untried = copy(S.E)
while untried is nonempty:
    # Use current insertion places in open patterns, including zero-count items.
    tied_items = all_minimizers(untried, key = i -> insertion_place_count(S, i))
    item = random_choice(tied_items)
    options = enumerate_insertions(item, S.C, rotation_allowed)
    if options is empty:
        remaining = limit - used_area(S)
        eligible = available_bins_with_area_strictly_below(remaining)
        if eligible is nonempty:
            pattern = open_empty_pattern(S, random_choice(eligible))
            options = enumerate_insertions(item, [pattern], rotation_allowed)
    if options is nonempty:
        option = select_by_cost_with_blinks(options, alpha, beta)
        apply_insertion_and_update_options(S, item, option)
        S.E = S.E without item
    untried = untried without item
return S
```

The pseudocode shows the order in Algorithm 2 lines 5–19. Under its area-only wording, an opened bin might fail the subsequent fit check. The published diagram and prose do not settle the treatment of that edge case. Removing a failed item from `untried` still leaves it in `E` for a later recreate pass. Recompute option counts as the working layout changes or maintain equivalent cache updates. Footnote 1 attributes `O(n)` most-restricted-item selection to a table of cached insertion options. The footnote does not give an `O(n)` bound for the entire recreate phase. (§4.3, Algorithm 2, footnote 1 p. 10)

### LAHC, goal restart and coordination (Algorithm 3, §§4.4–4.5)

```text
start = Solution(C = [], E = all_demanded_copies)
limit = +infinity
best = absent
repeat for each active area goal, with the same overall deadline:
    current = start
    history = [snapshot(start)] repeated Lh times
    accepted_moves = 0
    while deadline has not elapsed:
        candidate = recreate(ruin(current, limit, mu), limit)
        v = accepted_moves mod Lh
        if compare(candidate, history[v]) <= 0 or compare(candidate, current) <= 0:
            current = candidate
            if compare(current, history[v]) < 0:
                history[v] = snapshot(current)
            accepted_moves += 1
        if is_complete(current):
            best = snapshot(current)
            limit = used_area(best)
            start = ruin(best, limit, mu = 0)
            restart for the new limit
    return best
```

The iterative restart gives effect to the stated single deadline and tightening bound. Each new goal resets the counter and history to the new starting solution. On a rejected move the accepted state and history are untouched. An initial ruin on the empty state is a no-op, which matches Fig. 3 starting with recreate. The initial state needs no other constructive heuristic. (§4, Fig. 3, Algorithm 3 lines 2–19 and p. 14)

For parallel search, run this process separately per worker. Publish a complete candidate as the new global incumbent only if its open area is strictly lower than the current global limit. The published limit must eventually constrain every worker, including stale workers already building a candidate. Workers use their own patterns when adapting to the lower limit. They do not use another worker's layout as a search seed. A shared synchronization design must preserve monotonic decrease and avoid racing a worse or equal-area incumbent over a better one. The paper specifies the bound and incumbent semantics. It leaves the mechanism, polling point, and history treatment on remote bound updates open. (§4.5, §4.1, Algorithm 3)

## 5. Tuning, runtime and hyperparameters

GDRR solves each instance directly by stochastic optimization. There are no training epochs, minibatches, model weights, learning rates, training optimizer settings, or learning-rate or temperature scheduler. The area-bound schedule is driven by each new complete solution. The only reported runtime-dependent parameter change is the history-length adjustment in §5.7. (§§4.1, 4.4.2, 5.1, 5.7)

The authors tuned on the Ortmann, Ntene and Van Vuuren variable-sized-bin dataset, where results can change more gradually with area. They held other parameters fixed while varying each one, with `Lh` and `μ` tuned together. The tuning target was solution quality at 600 seconds with 8 threads. The paper reports final settings and size bands. The search grid, seeds, number of tuning repetitions, and selection statistic are open. (§5.1 pp. 15–16)

| Parameter or experimental setting | Stated value or rule | Exact paper location |
| --- | --- | --- |
| Leftover exponent `α` | `1.2` in experiments. The authors report little effect once `α > 1` | §5.1 p. 15, Leftover valuation power. Defined in §4.3.1, Eq. (2) and used by Eqs. (1), (4) |
| LAHC history length `Lh` | `2000` for `0 < N ≤ 100`, `1000` for `100 < N ≤ 300`, `500` for `300 < N ≤ 500` | §5.1 pp. 15–16, History Length. §4.4.2 and Algorithm 3 lines 2, 8 |
| Mean ruin removals `μ` | `8` for `0 < N ≤ 100`, `6` for `100 < N ≤ 300`, `4` for `300 < N ≤ 500` | §5.1 p. 16, Average number of removed nodes. §4.2 and Algorithm 1 line 3 |
| Actual ruin removal draw | Inclusive uniform `1 … 2μ−1` for each normal ruin. The loop may run longer for the strict area bound | §4.2 pp. 8–9, Algorithm 1 lines 3–7 |
| Goal-transition ruin `μ` | `0` for restoration of the strict bound after a complete incumbent | §4.4.2, Algorithm 3 line 17 |
| Blink rate `β` | `0.05` in experiments, also the explanatory example | §5.1 p. 16, Blink rate. §4.3.2, Eq. (3) |
| Initial `A_lim` and start | `+∞`, no patterns and every demanded copy excluded | §4.4.2 p. 14, final paragraph |
| Bin area limit update | Set to the exact sum of opened-bin areas of the new complete incumbent. Future patterns must fit strictly below it | §4.1, Fig. 4, Algorithm 3 line 16, Algorithm 1 line 4, Algorithm 2 lines 8–10 |
| Rotation and bin catalog | Fixed item orientation for `O`, optional `90°` for `R`. Identical bins for `2BP`, heterogeneous bins for `2VSBP` | §1 pp. 1–2, §4.3.1, §§5.2–5.5 |
| First-cut options | Vertical and horizontal per permissible item orientation. At most four options per leftover when rotation is enabled | §4.3.1 p. 10, Fig. 6 |
| Guillotine-stage limit | Optional tree depth bound as a modeling mechanism. No numerical cap reported | §3 p. 4 |
| Main benchmark runtime and threads | `600 s`, `8` threads | §5 p. 15 and §5.1 tuning protocol, comparisons §§5.2–5.5 |
| Thread-count experiment | `1, 2, 4, 8, 16` threads at `600 s` | §5.6 p. 20, Fig. 7 p. 21, caption and x-axis |
| Runtime experiment | `8` threads. Labeled observations at `1, 2, 5, 10, 30` minutes. An additional leftmost point is approximately `0.5` minute from its plotted location | §5.7 p. 20, Fig. 8 p. 21, caption and x-axis |
| Runtime experiment history scaling | `Lh = 0.5 ×` the §5.1 value at `5 min`, yielding `1000`, `500`, and `250` for the stated bands. §5.7 states scaling with duration and gives this example. The full scaling and rounding rules are open | §5.7 p. 20, final two sentences, §5.1 bands |
| Figure-only exponent | `α = 2` in the `4 × 3` free-rectangle example | §4.3.1, Fig. 6 p. 11 caption |
| Hardware | Intel Xeon Gold 6240, `2.6 GHz`, `8 GB RAM` | §5 p. 15 |

## 6. Dataset preprocessing and evaluation

### Input preparation

Use the original benchmark instances and instance groupings. §5 points to the standardized Oliveira, Gamboa and Silva dataset collection in reference [26]. The collection identifies `CLASS` for the 10 standard identical-bin classes, `MB` for Pisinger and Sigurd, and `ONV` for Ortmann et al. §5.4 and Table 3 identify the Hopper–Turton instances by the three `M` classes and reference [17]. The exact source-file mapping for those classes and the data snapshot used by the Java experiments remain open. [Dataset catalog](https://github.com/Oscar-Oliveira/OR-Datasets/tree/master/Cutting-and-Packing/2D#literature-benchmarks)

- Preserve original dimensions, demanded quantities, permitted bin types, class labels, and any supplied stock. Treat each demanded copy as a piece to place. For Pisinger–Sigurd, allow unlimited stock of each type, as §5.4 states. Value bin usage by area in all four variants. (§§1, 3, 5.2–5.5, Algorithm 2)
- Set the rotation flag per experiment. The identical-bin suites reuse the same 500 instances for `O` and `R`. The heterogeneous suites reuse the same three datasets for `O` and `R`. (§§5.2–5.5)
- The paper reports a common dataset format. It gives no normalization, rescaling, augmentation, instance filtering beyond the sweep subset, or train/validation/test split. Ortmann is used in both tuning and reporting. The Rust release's input adapter uses JSON fields `Name`, `Objects`, and `Items`, reads item `Demand` and optional object `Stock`, and treats absent stock as unlimited. Those are directly inspectable adapter conventions. (§§5–5.7) [JSON schema](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/io/json_format.rs#L3-L48) · [Parser](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/io/parser.rs#L17-L58)

### Benchmark protocol and reporting targets

For each instance, run the solver with its variant, the §5.1 parameters for its `N`, and the stated §§5.2–5.5 budget. Evaluate the best complete packing. Validate that all demand is met, stock is respected where given, and each pattern has a valid guillotine tree before using it in group metrics. This validity check follows the problem definition. For identical bins count patterns and sum across the instances in each class and item-count category, then sum over classes. For variable bins compute utilization using §5.4's ratio and compare class and overall averages with Tables 3–5. The treatment of failed runs, number of repeats, seed policy, and exact utilization reducer for those tables are open. The paper does not give a protocol for equating runtime budgets across the comparison methods. (§§1, 3, 5.2–5.5)

| Comparison | Instances and grouping | Metric and paper result |
| --- | --- | --- |
| `2BP / O / G` | Berkey and Wang [1], classes 1–6. Lodi et al. [21], classes 7–10. Each class has 10 instances at each of 20, 40, 60, 80, 100 items, totaling 500 instances | Table 1, p. 17, `7,233` total bins. Compare to best results reported for ENH, CHBP, HHA, CFIH and HHTB. §5.2 notes runtimes of most comparators are about a minute or less, with ENH the exception to its comparison about GDRR runtime |
| `2BP / R / G` | Same 500 instances with item rotation | Table 2, p. 18, `6,986` total bins. Compare to CHBP, A-B, SVCRG, CFIH and HHTB. §5.3 notes that HHTB leads on some classes |
| `2VSBP / O / G`, Hopper–Turton [17] | M1–M3, five instances per category, 15 total | Table 3, p. 19, `97.85%` overall average utilization. §5.4 takes comparison values from Hong et al. [16] |
| `2VSBP / O / G`, Pisinger–Sigurd [28] | Classes I–X with no per-type bin-stock limit | Table 4, p. 20, `90.66%` overall average utilization. §5.4 takes comparison values from Hong et al. [16] |
| `2VSBP / O / G`, Ortmann et al. [27] | Nice and pathological item categories with 25, 50, 100, 200, 300, 400, 500 items and 2–6 bin types | Table 5, p. 20, `94.04%` Nice, `96.43%` Path, and `95.24%` overall. §5.4 takes comparison values from Hong et al. [16] |
| `2VSBP / R / G` | The same three heterogeneous datasets with rotation | §5.5 p. 19. The authors report the results in the online solutions supplement and cite no baseline for this variant |
| Thread and time sweeps | First instance with six different bins from each class of Ortmann et al. [27] | §§5.6–5.7, Figs. 7–8 p. 21. Report average utilization by thread count and by runtime. Fig. 7 shows roughly a half-percentage-point gain from one to four threads. Fig. 8 shows continued gains through 30 minutes |

The class and overall percentages are distinct reporting levels. For example, Table 4's rounded GDRR class percentages average to `90.57%`, while the printed overall figure is `90.66%`. The table does not establish an exact instance weighting or another reduction rule. Preserve the published target when labeling a reference value. (§5.4, Table 4)

## 7. Repository audit and public implementation evidence

The `Shelf-by-Sheet` checkout was on `main` at `1516d22`. The only tracked file was the one-line `README.md`. The working tree contained the paper PDF, empty `paper/notes.md` and `PAPER_SPEC.md`, and skill metadata. There were no generated solver modules, tests, manifests for the solver, or benchmark instance files to compare with the paper. Every implementation responsibility in §2 is therefore absent from the current local tree. [Local README](README.md)

The updated preprint title page links Jeroen Gardeyn's Rust implementation. The author states that the Java implementation used for the paper experiments is private. The Rust release is useful evidence for individual undocumented behaviors. Its search and example configuration differ from the published procedure in the following ways. [Author's code release and provenance](https://github.com/JeroenGar/gdrr-2bp/blob/main/README.md#L1-L11)

| Area | What the public Rust code does | Paper setting for this specification |
| --- | --- | --- |
| Ruin | Samples three layouts and favors lower utilization during normal ruin. Uses a different removal-count draw. When the bound is violated, removes whole lowest-utilization layouts | Algorithm 1 uses a uniform pattern, then a random item or structure node, and the stated `1 … 2μ−1` draw. Continue the same removal process when the cap requires it. [Rust ruin](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/gdrr.rs#L155-L209) |
| Recreate | Works over part types with quantities. Counts cached options including in-stock empty layouts, blinks in item selection, can stop early, limits enumeration of existing-layout blueprints, and samples from fitting new-layout blueprints | Algorithm 2 gives each excluded item a chance, ranks it by restriction in the current patterns, chooses placements with blinks, and opens an area-eligible bin only after finding no existing option. [Rust recreate](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/gdrr.rs#L212-L362) |
| LAHC | Uses a deque, appends copies of the latest best value, and clears history to the empty-problem cost on a lower area bound | Algorithm 3 uses a circular array initialized to the new starting solution, improves one slot on strict improvement and advances on accepted moves only. [Rust LAHC](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/gdrr.rs#L70-L145) |
| Comparator and finite blink | Compares excluded area first and leftover value second. Its rank selector returns the last candidate if all blink | Eq. (4) agrees with the ordering. The finite-list fallback supplements Eq. (3) as recorded below. [Rust comparator](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/lib.rs#L13-L22) · [Rust rank selector](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/util/blink.rs#L27-L35) |
| Runtime and output | Can cap iterations, stop at the smallest sheet value, or return an incomplete incumbent when no complete result exists | The paper uses the wall-clock protocol in §5 and returns the best complete solution in Algorithm 3. No-complete handling is open in the paper. [Rust stop and synchronization](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/sol_collectors/global_sol_collector.rs#L60-L101) · [Rust result selection](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/gdrr_main.rs#L90-L104) |
| Example config | `600 s`, `4` threads, rotation enabled, `μ=6`, `β=.01`, `α=2`, `Lh=500`, sheet area valuation | §§5–5.1 govern reproduction runs. [Rust example](https://github.com/JeroenGar/gdrr-2bp/blob/main/examples/config.json#L1-L10) |

## 8. Ambiguity table

`SPECIFIED` means the paper determines the behavior. `PARTIALLY_SPECIFIED` means it states a rule with an open case, leaves a material choice, or contains conflicting wording. `UNSPECIFIED` means the paper gives no choice. `ASSUMPTION` is an explicit interpretation proposed in this document. `FROM_OFFICIAL_CODE` records the source of a supplemental decision. The official code is the publicly linked Rust release. “Open” in the chosen value column means no default has been adopted.

| Decision | Status | Evidence | Chosen value | Alternatives |
| --- | --- | --- | --- | --- |
| Area boundary and incumbent | SPECIFIED | §4.1, Fig. 4, Algorithm 1 line 4, Algorithm 2 lines 8–10, Algorithm 3 lines 14–17 | Strict `used_area < area_limit`. A complete incumbent sets the new limit to its area | An inclusive bound would admit equal-area candidates and conflicts with the algorithms |
| LAHC accept equality with the current solution | SPECIFIED | Algorithm 3 line 9 includes `≤ 0` in both arms. §4.4.2 describes the current arm as improvement in prose | Accept `≤ 0` for either comparison, update the slot on strict improvement only, advance on acceptance only | Requiring strict improvement in the current arm follows only the prose wording |
| Starting state and seed construction | SPECIFIED | §4.4.2 p. 14, Fig. 3, Algorithm 3 | Start with no open pattern, all items excluded, and infinite area bound | Starting with a separate constructive heuristic is unnecessary for this procedure |
| Empty ruin draw range when `μ=0` | ASSUMPTION | Algorithm 3 line 17 passes zero, Algorithm 1 line 3 gives an empty range then, and §4.1 describes ruining until the new cap is satisfied | Zero quota, skip the RNG, and use the strict area condition alone | Separate area-only function with the same removal distribution |
| Ruin when no pattern or removable node exists | ASSUMPTION | Algorithm 1 lines 4–7 samples a pattern even when the start has none (§4.4.2 p. 14). No node may remain if the quota exceeds the available removals. The public code stops when no layout is left. [Rust guard](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/gdrr.rs#L155-L166) | Exit the ruin loop when there is no valid target. The start with `C=[]` proceeds directly to recreate. Sampling a retained empty pattern with no removable node is open under the failed-opening decision below | Skip the initial call explicitly, truncate the quota to achievable removals, or exclude or release empty-only patterns as part of the failed-opening policy |
| Recursive restart and deadline | ASSUMPTION | Algorithm 3 lines 5, 17–19 and §§4, 4.4.2 describe a restart under the new bound until stopping, while literal recursion does not specify what the caller does after the recursive call | Tail restart under one deadline with new goal state and fresh history | Use recursion with immediate return and shared stop state |
| Stock tracking and bin sampling unit | PARTIALLY_SPECIFIED | Algorithm 2 lines 9–11 select a random eligible bin. §5.4 explicitly gives unlimited stock for Pisinger–Sigurd | Preserve supplied stock and unbounded types. Sampling distribution over types versus stocked copies is open | Sample distinct eligible types uniformly or sample finite units proportionally to available stock |
| New-bin fit eligibility and failed opening | PARTIALLY_SPECIFIED | Algorithm 2 lines 9–12 specify the area check, add the empty pattern, then regenerate options. It does not give a cleanup step if none exist. The Rust code samples fitting new-layout blueprints. [Rust new-bin selection](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/gdrr.rs#L348-L361) | Pseudocode keeps the stated area-only check and order. Any additional fit filter or cleanup policy is open | Keep the new empty bin as written, filter by fit before opening, roll back a failed opening, or retry with another eligible bin |
| What counts as a distinct insertion place | PARTIALLY_SPECIFIED | §4.3 describes the number of possible insertion places. §4.3.1 distinguishes options by rotation and split orientation. Footnote 1 describes an option cache | Rank by fewest current placement opportunities. The precise count unit is open | Count distinct leftover leaves, feasible leaf/orientation pairs, or complete cut options. The Rust cache counts entries by type and includes empty layouts |
| Most-restricted item ties | PARTIALLY_SPECIFIED | §4.3 p. 10 calls for a random item among ties | Random choice among tied item copies. Exact tie sampling and RNG remain open | Uniform copies, or sample types with multiplicity weights to get the same distribution if quantities are compressed |
| Equal-cost option ranking | UNSPECIFIED | §4.3.2, Eq. (3), and Fig. 6 (a) and (d) with equal costs | Open | Stable enumeration, randomized tie order, or equal-cost grouping with an explicitly different rank rule |
| Insertion cost in Fig. 6(c) | SPECIFIED | Eqs. (1)–(2) and the residual areas `8` and `2` printed in Fig. 6(c), p. 11 | `76` from `12² − (8² + 2²)` | The figure's printed `74` is an arithmetic discrepancy |
| Finite all-blink fallback | FROM_OFFICIAL_CODE | Eq. (3) has infinite rank support and Algorithm 2 line 14 requires a chosen option when available. [Rust finite-list fallback](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/util/blink.rs#L27-L35) | Use the last-ranked option when all `K` candidates blink. The last rank gets probability `β^(K−1)` | Retry blinks or use the best option, both of which change the finite distribution |
| Empty bin representation and first cut | PARTIALLY_SPECIFIED | §3 requires alternating cuts and §4.3.1 allows both first-cut directions. The Rust code constructs H and V empty layout variants. [Rust empty layouts](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/problem.rs#L62-L89) | Permit both first real cut directions. Storage and dummy-root handling are open | Blank leftover root with promotion after insertion, or a root plus a full-size leftover child for each initial orientation |
| Tree normalization and zero-sized residuals | ASSUMPTION | §3 and Figs. 2, 5–6 specify partition geometry and alternating levels but omit normalization rules | Represent positive-area pieces. Drop zero-sized residuals and degenerate cuts. Merge same-direction structure at its enclosing stage | Keep zero-area placeholders or unary nodes with a documented policy for ruin sampling, stage counts and option ranking |
| Square rotation, one-axis fit and duplicate options | PARTIALLY_SPECIFIED | §4.3.1 gives up to four options per leaf. Fig. 6 illustrates only nondegenerate cases. The Rust geometry can return early for one-axis fit. [Rust insertion shapes](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/core/entities/node.rs#L48-L85) | Allow only feasible placements. Whether identical realizations occupy multiple candidate ranks is open | Keep distinct orientation/cut labels even for equivalent geometry or deduplicate by final cut tree |
| Leftover merge and removal normalization | PARTIALLY_SPECIFIED | §4.2 and Fig. 5 show sibling-leftover expansion, subtree removal and root release. The exact consolidation and collapse procedure is missing. [Rust node removal](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/core/entities/layout.rs#L111-L207) | Restore the removed region, expand contiguous leftover space as illustrated, and release an emptied bin after ruin. General sibling and unary normalization is open | Keep separate free strips in corner cases, coalesce through geometry-preserving sibling reorder, or follow a documented node-normalization routine |
| Stage bound and physical cut effects | PARTIALLY_SPECIFIED | §3 gives maximum depth as the way to impose a stage cap. §1 and Fig. 6 use ideal partition cuts without kerf or trim dimensions | Use the paper's ideal rectangular geometry. No numerical stage cap is selected for the benchmark profile | Add a supplied stage cap for a different test condition. Kerf or trim would change the problem definition |
| Coordinate convention and output format | UNSPECIFIED | §3 uses relative positions and the solver returns a cut forest in Algorithm 3 | Coordinate convention and serialization are open | Serialize the tree directly or derive ordered absolute placements when exporting |
| Numeric precision and tie comparisons | UNSPECIFIED | Eqs. (1)–(4) define real values and exact comparisons but give no float type, sum strategy or tolerance. [Rust leftover arithmetic](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/core/leftover_valuator.rs#L1-L16) | Preserve strict area and lexicographic comparison. Machine types, rounding and tolerance are open | Exact integer geometry with `f64` valuation as in Rust, compensated sums, or higher precision |
| RNG, seeds, repetitions and reproducibility | UNSPECIFIED | Algorithms 1–2 and §4.3.2 specify randomized operations. §§5–5.7 omit PRNG, seeds and run counts. [Rust seed handling](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/optimization/problem.rs#L35-L47) | Open for historical replication | Log independent worker seeds and number of repeats for a new run, or use one worker with a fixed seed for deterministic diagnostic runs |
| Shared area-limit update and history | PARTIALLY_SPECIFIED | §4.5 shares the bound and retains independent worker solutions. It does not define synchronization timing, rejected stale candidates, or history reset on externally lowered caps | Keep a monotonic global bound and a consistent complete incumbent. Worker delivery, history reset and cancellation details are open | Atomically publish incumbent and limit or use a coordinator queue. Apply a remote update at the next safe iteration, with a documented history policy |
| Stopping and no complete result | PARTIALLY_SPECIFIED | §4 and §5 use a time limit. Algorithm 3 passes in and returns `S_best` and does not define an output when it is absent. [Rust return behavior](https://github.com/JeroenGar/gdrr-2bp/blob/main/src/gdrr_main.rs#L94-L104) | Run to the stated deadline and evaluate a complete incumbent. Represent an absent complete incumbent explicitly. Any incomplete-result export or proven-bound early stop is open | An optional incomplete result, a distinct time-limit status, or proof-based early stop if separately documented |
| Instance sizes outside the tuning bands | UNSPECIFIED | §5.1 defines `Lh` and `μ` only for `0 < N ≤ 500` | Open outside the reported domain | Require explicit settings, extrapolate the final band, or tune separately |
| Runtime-to-history adjustment | PARTIALLY_SPECIFIED | §5.7 gives half of the §5.1 `Lh` at 5 minutes and states scaling with time. Fig. 8 leaves its shortest run unlabeled | Reproduce the explicit 5-minute setting. Exact settings elsewhere and the shortest plotted runtime are open | Linear scaling from 600 seconds with a documented integer rounding rule, or recover settings from experiment records |
| Thread and runtime sweep variants | PARTIALLY_SPECIFIED | §§5.6–5.7 specify the Ortmann subset and Figs. 7–8 give the tested axes and budgets. These sections do not state the rotation setting or repeat counts | Use the named subset and budgets. Historical rotation and repeats are open | Recover run records or evaluate both rotation settings and report them separately |
| Benchmark source snapshot and utilization reduction | PARTIALLY_SPECIFIED | §5 and [26] give a shared repository, §§5.2–5.5 describe the groups, §5.4 gives per-solution utilization, and Tables 3–5 report averages | Preserve the paper's grouping and equation. Historical file versions, raw instance order, averaging/weighting and failure handling are open | Match original identifiers using the archived solution set if accessible. A new study can document a manifest and per-instance arithmetic means |
| Raw results and rotated variable-bin targets | PARTIALLY_SPECIFIED | §§5 and 5.5 explicitly reference the publisher's online solutions supplement. The local preprint ends with references on p. 24 and has no attachment | Use printed Tables 1–5 as references. Per-instance solution checks and §5.5 results remain unverified | Obtain the supplement or a verified author archive before asserting per-instance agreement |

## Release verification and app boundaries

| Requirement or decision | Paper source | Release evidence |
| --- | --- | --- |
| Tree partitions stock into edge-to-edge guillotine cuts, part leaves and leftover leaves | [§3 and Fig. 2](https://arxiv.org/html/2508.19306v1#S3) | The app uses binary cuts to account for one blade pass at a time. The replay asserts stock geometry, orientation, live sources, net kerf and exact inventory. [App replay](tests/support/replay.ts) |
| Lower the capacity goal, remove cutting subtrees, and reinsert from either split direction | [§§4.1–4.3.1 and Fig. 5](https://arxiv.org/html/2508.19306v1#S4) | Improved uses a fixed-size stock sheet count and a seeded, attempt-bounded search. A candidate needs fewer sheets and a complete validated replay. The baseline uses greedy first-fit. [App engine](src/engine.ts) |
| Class 2 with 20 items compares the sum of bin counts of all ten instances | [§5.2, Table 1](https://arxiv.org/html/2508.19306v1#S5.SS2) | The pinned Rust reimplementation uses seed 0, one worker and 1,000 iterations at most. The original Java run used eight workers and 600 seconds. [Config](reproduction/class02-020.config.json) · [Observed result](reproduction/class02-020.observed.json) · [Deviations](REPRODUCTION_NOTES.md#table-1-minimal-reproduction) |

The TypeScript planner's seed and attempt cap are app settings. The paper's insertion-cost scoring, blinks, late acceptance, rotation and multithreading are covered above as research requirements. The local demonstration of the paper's aggregate uses the pinned Rust reference and its zero-kerf geometry.
