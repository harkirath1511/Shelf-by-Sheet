# GDRR Reproduction Notes

## Solver under test

The local checkout had a paper and specification. The runnable implementation used here is the authors’ public Rust GDRR CLI at `6531beebef5b04f856fbd2e39c8fa31f1d4858bc`. The paper’s benchmark implementation was written in Java and is private. The Rust source was built without changes. [Upstream provenance and CLI](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/README.md)

The fixture uses §5.1’s settings for up to 100 items, with `α=1.2`, `β=0.05`, `μ=8`, and history length `2000`. Its one worker, seed `0`, and 1,000-iteration cap are smoke-test settings. The fixture exercises the Rust code’s fixed-orientation, zero-kerf geometry. [Paper specification](PAPER_SPEC.md)

## What to port for the app

- **From §3** Port the cut tree, including the split axis, rectangle dimensions, ordered children, and part or offcut leaves. One tree can supply both drawing coordinates and a guillotine cut sequence. The Rust export sorts siblings by utilization, so replay derives a valid cut order from the export. Treat unary wrappers and zero-area leftovers as non-cuts. [Tree and export](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/io/parser.rs#L89-L137)
- **From §4** Port the fitting and splitting rules for greedy insertion, plus subtree removal and reinsertion for the improved planner. The Rust solver has its own ruin sampling and acceptance details. Use [the paper specification](PAPER_SPEC.md#7-repository-audit-and-public-implementation-evidence) to distinguish those choices from the paper. [Rust insertion geometry](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/core/insertion/insertion_blueprint.rs#L56-L89) · [Rust ruin and recreate](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/gdrr.rs#L155-L298)
- **App choices** Add kerf to split geometry and replay, derive the bookshelf cut list from its dimensions, and keep both planners in plain TypeScript. The app’s comparison uses identical parts, sheet and kerf settings, with sheet count and elapsed planner time recorded for each run.

## Smallest TypeScript port

Start with a pure cut-tree replay function and the verified two-panel fixture. It should consume each live rectangle once per operation and emit the resulting rectangles, part labels, and cut sequence. A cut record needs the sheet and source-rectangle IDs, split axis, edge offset, and resulting rectangle IDs. Derive the line endpoints from the current rectangle. Keep distinct IDs for individual part copies and for offcuts that may be cut later.

For a planner that accepts blade width, use the same binary split function for candidate generation and replay. Along the cut axis, require `near + kerf + far = parent`, and keep the other dimension unchanged. Exact-fit leaves consume no cut. Define the displayed offset from the selected rectangle edge to the near edge of the cut. Inputs are rectangular parts with IDs, labels, dimensions and quantities, one stock size, and kerf. Outputs are sheet count, positioned and labeled parts, offcuts, ordered cuts, and any unplaced demand. Use the zero-kerf smoke fixture and the `800 × 300 mm` exact-fit case as regression checks. At `3 mm` kerf, that sheet cannot supply both `400 × 300 mm` panels.

Feed the shared split function from a greedy planner first. The improved planner can remove a subtree or a group of parts, repack with the same placement routine, and retain the best complete plan by sheet count. A single stock size, fixed orientations, and one search worker are Shelf by Sheet choices. A bounded search with direct candidate enumeration is sufficient for the first port. Release a sheet once ruin removes its last item. [Runtime audit](VERIFICATION.md#solver-audit-for-sections-3-and-4)

## Standalone TypeScript engine

The engine uses the paper’s §3 cut tree and §4.3.1 corner splits. It emits a binary node for each physical cut, including consecutive cuts on the same axis. The greedy policy sorts parts by decreasing width, then height, and scans existing sheets in order before opening a sheet. It cuts the row first when both axes need cuts. These are app choices for the basic planner. [Engine](src/engine.ts)

`generateBookshelfParts(dimensions)` returns one labeled part per physical panel. Its `widthMm` and `heightMm` describe the fixed cutting orientation on the sheet. `planCuts(parts, stock, kerfMm)` returns the cut trees, layouts, offcuts, and ordered steps. `replayCutTree(tree, stock, kerfMm, sheetId)` derives the same outputs for one sheet.

**[ASSUMPTION]** The full blade band must lie inside the cut rectangle. A zero-size remainder becomes kerf alone, and a part that already matches the rectangle uses no cut. Bookshelf height must leave positive clearance after stacking the horizontal panels. [Engine verification](VERIFICATION.md#typescript-engine)

## Furniture visualization

The studio uses engine part IDs and dimensions to construct and select individual 3D boards. Equal shelf spacing, the birch finish, exploded offsets, camera framing, and the small animated gap between replay pieces are presentation choices for Shelf by Sheet. All displayed cut endpoints, offsets, result dimensions and kerf values come from the ordered engine replay of the §3 cut tree. [Studio verification](VERIFICATION.md#interactive-3d-studio)

## Improved planner

The app's adaptation uses the strict capacity goal from §4.1, the root and subtree removals from §4.2 and Fig. 5, and both guillotine insertion orders from §4.3.1. With identical stock sheets, reducing sheet count also reduces total stock area. Replay applies the app's kerf and fixed orientation to every candidate before the engine checks its full part inventory. [Paper §4](https://arxiv.org/html/2508.19306v1#S4)

**[ASSUMPTION]** The app initializes from Basic and uses a total budget of 48 attempts with xorshift32 seed `0x6d2b79f5`. It targets the sheet with the smallest finished-panel area, breaking ties by sheet order. The first attempt uses existing offcuts. Subsequent attempts reopen one cut subtree on a retained sheet, selecting its root every fourth retry when that root is a cut. Recreate uses first-fit placement with a seeded shuffle of displaced parts and alternates the first cut direction on retries. Each attempt has one fewer sheet available than the current best. The app uses direct improvement and omits the paper's insertion costs, blinks, late acceptance and parallel workers. [Benchmark](README.md#app-benchmark)

## Table 1 minimal reproduction

**PARTIAL MATCH.** Section 5.2, Table 1 reports 10 bins total for the ten Class 2 instances with 20 items each. The current run used exactly 10 bins, one per instance, and replayed all 200 items with the original dimensions and fixed orientation. The comparison tolerance is zero bins. This row tests complete fixed-orientation guillotine packing at the paper's aggregate scope. Ten is the lower bound for ten nonempty jobs. [Paper §5.2](https://arxiv.org/html/2508.19306v1#S5.SS2) · [Per-instance result](reproduction/class02-020.observed.json)

| Condition | Paper | Local run |
| --- | --- | --- |
| Instances | Ten Berkey–Wang Class 2 instances with 20 items | `CLASS02_020_01` through `CLASS02_020_10` from files `51.json` through `60.json` in the cited OR-Datasets collection |
| Stock and cuts | Identical stock, fixed orientation, guillotine cuts, no modeled blade gap | Unlimited 30 × 30 stock per instance, fixed orientation, replayed edge-to-edge at zero kerf |
| Search parameters | §5.1 sets α = 1.2, β = 0.05, μ = 8, history = 2,000 for this row | Same values |
| Implementation and compute | Original Java solver, eight workers, 600 seconds. Per-run seeds and dataset revision are unspecified | Authors’ pinned Rust solver, one worker, seed 0, at most 1,000 ruin-and-recreate iterations. The solver can terminate earlier. No wall-clock or stage cap |
| Metric | Sum of bins across complete packings | Same metric, with every tree replayed and validated |

**[ASSUMPTION]** The pinned OR-Datasets snapshot represents the published Class 2 input group. The paper names the collection and group, and does not identify the exact repository revision. The only fixture transformation groups the ten existing JSON objects into one array. Original item order, multiplicities, and stock remain intact. The full dataset stays upstream. [Pinned source](https://github.com/Oscar-Oliveira/OR-Datasets/tree/e2e151cf241ab97d860f657cbfe515232e7096d7/Cutting-and-Packing/2D/Datasets/CLASS/json) · [Retained fixtures](reproduction/class02-020.instances.json)

Run `npm run setup:rust` and `npm run reproduce:minimal`. The Rust checkout and its Cargo lockfile are pinned. The run record retains the seed and budget, platform, tool versions, input and lockfile hashes, raw CLI statistics and end-to-end runtime for each instance. The runner keeps generated solver JSON trees under `.gdrr-smoke/class02-020/`. The original Java implementation is private, so these results establish agreement for the selected metric and input group under the documented Rust settings. [Upstream provenance](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/README.md) · [Pinned config](reproduction/class02-020.config.json)

The earlier empty-sheet finding remains in the pinned upstream code. The app drops emptied trees from the result, and the app and Rust replay checks reject any emitted sheet without a requested panel. [App replay assertion](tests/support/replay.ts) · [Rust replay assertion](scripts/gdrr.mjs)
