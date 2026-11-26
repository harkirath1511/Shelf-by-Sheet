# GDRR Smoke Test Verification

## Commands run

```sh
cargo run --locked --release --manifest-path .gdrr-smoke/upstream/Cargo.toml --bin gdrr_main -- tests/fixtures/gdrr-two-panels.json tests/fixtures/gdrr-smoke-config.json .gdrr-smoke/solution.json
node --test tests/gdrr-smoke.test.mjs
```

Both commands passed. The CLI placed both 400 × 300 mm panels on one 1,000 × 600 mm sheet at 40% utilization and reported 100% of requested part area included. The study’s benchmark runs are outside this fixture check.

## Observed cut replay

1. Cut vertically 400 mm from the left edge of the full sheet, across its 600 mm height. This yields a 400 × 600 mm strip and a 600 × 600 mm offcut.
2. Cut horizontally 300 mm from the top edge of the 400 × 600 mm strip, across its 400 mm width. This yields two 400 × 300 mm panels.

The smoke test checks the stock dimensions, part type, count, fixed dimensions, bounds, and nonoverlap. Each tree split must tile the current rectangle across the cut axis, so the derived cut spans that rectangle edge to edge and all part leaves are reproduced. The output also contains a unary root and a zero-height leftover marker. These do not create physical cuts.

## Changes needed to run

The fixture, run configuration, and test harness were added locally. The initial one-iteration cap let the solver worker exit before the coordinator sent its bound update, which emitted a closed-channel diagnostic after packing succeeded. The first smoke test used a time cap to let the coordinator stop the worker at the minimum sheet area. The release fixture uses a 1,000-iteration cap and replays the exported result. No changes to the upstream Rust source were needed.

## Solver audit for sections 3 and 4

The smoke test passed again against pinned revision `6531beebef5b04f856fbd2e39c8fa31f1d4858bc`. The upstream library suite passed all seven tests with `cargo test --manifest-path .gdrr-smoke/upstream/Cargo.toml --lib`. It covers configuration, leftover valuation, and the solution comparator. [Paper §3](https://arxiv.org/html/2508.19306v1#S3) · [Paper §4](https://arxiv.org/html/2508.19306v1#S4)

### Input to output

The test passes `gdrr-two-panels.json` and `gdrr-smoke-config.json` to `gdrr_main`. The CLI deserializes `Objects`, `Items`, and config. The parser maps stock and dimensions to `SheetType`, demand and dimensions to `PartType`, and disables rotation with `Rotation::Default`. The optimizer updates each sheet’s `Layout`, a tree of `Node` records. A node with children encodes a split on its `H` or `V` axis. A leaf with a part type is a finished panel. A leaf without one is an offcut. [Test entry](tests/gdrr-smoke.test.mjs#L8) · [CLI entry](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/gdrr_main.rs#L29-L96) · [Instance parser](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/io/parser.rs#L17-L58) · [Sheet tree](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/core/entities/layout.rs#L14-L44) · [Node](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/core/entities/node.rs#L15-L28)

The CLI exports a `CuttingPatterns[].Root` tree per sheet. Each JSON node records dimensions, child nodes, and a structure, item, or leftover tag. The export gives sibling order, which the serializer sorts by utilization. The ordered saw operations and absolute coordinates are derived during replay. They are absent from the JSON schema. [Export schema](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/io/json_format.rs#L50-L85) · [Tree serializer](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/io/parser.rs#L89-L137)

An independent replay kept a map of live rectangles. Each operation consumed an existing rectangle, checked its full cross-axis span, and created two children. On the original sheet it cut from `(400,0)` to `(400,600)`, then cut the surviving 400 mm wide strip from `(0,300)` to `(400,300)`. The final leaves matched both requested panels and a `600 × 600 mm` offcut. The replay also validated the one- and two-worker results and both complete repacking layouts below.

### Paper behavior and runtime evidence

| Paper feature | Pinned Rust behavior and source | Verified by running |
| --- | --- | --- |
| §3 cut tree | One tree per sheet. `H` and `V` define child partitions. Unary wrappers and zero-size leftovers can survive export. [Layout and insertion](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/core/entities/layout.rs#L24-L108) | The smoke test and independent replay validated the two physical cuts and all leaves. The wrapper and marker each required zero cuts. |
| §4.1 strict area goal | Subtracts one unit from the integer budget and lowers the limit on a complete incumbent. [Search loop](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/gdrr.rs#L83-L103) · [Bound update](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/sol_collectors/local_sol_collector.rs#L55-L82) | The seeded run reported a complete three-sheet incumbent, a two-sheet incomplete candidate, then a complete two-sheet incumbent. |
| §4.2 ruin | Removes item or structure subtrees and restores quantities. Normal ruin favors low-utilization sheets, and an over-budget state releases whole sheets starting with the least utilized. The paper uses a uniform pattern draw and a different removal-count range. [Ruin](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/gdrr.rs#L155-L209) · [Remove node](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/problem.rs#L132-L152) | Direct last-part and root-removal probes checked inventory. The seeded run demonstrated repacking after a reduced sheet budget. The sheet sampling distribution was inspected in source. |
| §4.3 recreate | Works over types and quantities, counts options including available fresh sheets, and prioritizes cached existing placements. New-sheet placement is sampled from fitting blueprints. Existing candidate collection is capped and recreate can stop early. The paper considers each excluded item in turn. [Recreate and selection](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/gdrr.rs#L212-L362) | The smoke run placed identical copies into a new sheet and then its leftover. The seeded multi-type run completed all four demands on two sheets with the same seed and inputs as the one-iteration run. The cache cap and early-stop rule were inspected in source. |
| §§4.3.1–4.3.2 scoring and blinks | Computes powered leftover delta, sorts existing placements, and blinks over ranks. Blinks also influence Rust’s type selection. The rank selector falls back to its last candidate. [Insertion cost](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/core/insertion/insertion_blueprint.rs#L22-L53) · [Blink helpers](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/util/blink.rs#L14-L35) | Direct probes obtained Figure 6’s equation-derived costs `62, 76, 92, 92` in ascending order. They selected rank one with no blinks and the last rank when all blinked. The probability distribution was inspected in source. |
| §§4.4.1–4.4.2 comparator and LAHC | Compares excluded area first and favors more leftover value on ties. Uses a deque filled from best scores and resets it to empty-problem cost when the goal tightens. The paper uses a circular history initialized to the new start and replaces one slot on strict improvement. [Comparator](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/lib.rs#L13-L33) · [LAHC](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/gdrr.rs#L70-L145) | Upstream tests checked primary score, tiebreak and equality. The seeded run logged fewer accepted moves than iterations, exercising rejection. Individual deque slots were inspected in source. |
| §4.5 workers | Workers keep independent search state. A coordinator broadcasts lower limits and keeps the best complete result. [Worker setup](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/gdrr_main.rs#L73-L92) · [Broadcast](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/sol_collectors/global_sol_collector.rs#L117-L134) | With `nThreads: 2`, both workers finished and the best one-sheet plan replayed. The run did not force a worker to adopt a strictly lower bound from its peer. |

### Probe settings and findings

- **Repacking** Used a single stock size `1000 × 600 mm`, stock `3`, and six full-height parts with widths `600, 500, 300, 200, 200, 200 mm`. Used the smoke configuration with `randomSeed: 2` and changed `maxRRIterations` from `1` to `1000`. The incumbent improved from three sheets to two with complete demand in both runs. This measures the effect of more iterations on this instance. It supplies no timing comparison with a separate greedy planner.
- **Kerf** With one `800 × 300 mm` sheet and two `400 × 300 mm` parts, adding `kerf: 3` to the config still produced a full-sheet zero-kerf tiling. The field was absent from the CLI’s loaded config and split arithmetic leaves no blade gap. [Config schema](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/config.rs#L5-L19) · [Split arithmetic](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/core/insertion/insertion_blueprint.rs#L56-L89)
- **Empty-sheet bug** Removing the only item via `Problem::remove_node` restored item demand, but left a part-free layout open, stock at zero, and material area charged at `600000 mm²`. The structural root fails the all-empty-leaves predicate. Removing the root explicitly released the sheet and restored stock. In a port, release a sheet when its item-leaf count reaches zero. [Emptiness predicate](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/core/entities/layout.rs#L236-L244) · [Inventory release](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/problem.rs#L132-L152)
- **Bounded-run diagnostics** A capped worker can finish before the coordinator broadcasts. The audit reproduced the closed-channel message and `inf` rate output on a sub-millisecond run. Both capped runs exported valid complete results. [Rate reporting](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/src/optimization/gdrr.rs#L47-L56)

## TypeScript engine

Run `npm test` with Node.js that supports TypeScript type stripping. Run `npm run test:rust` separately with the pinned checkout installed as described in the README. Verified with Node.js 26.10.0. The engine suite passed seven tests, the Rust smoke test passed, and the engine passed a strict TypeScript check with only the ES2022 standard library types.

| Bookshelf width | Parts | Stock with 3 mm kerf | Physical cuts |
| --- | --- | --- | --- |
| 600 mm | Two 900 × 300 mm sides, four 564 × 300 mm horizontals | One 1,220 × 1,220 mm sheet | 10 |
| 700 mm | Two 900 × 300 mm sides, four 664 × 300 mm horizontals | Two 1,220 × 1,220 mm sheets | 12 |

The tests independently replay each ordered sequence from live stock rectangles. They check rectangle identity, edge-to-edge geometry, the blade gap and removed area, final panel IDs and dimensions, and stock bounds. The suite also verifies stable labels, invalid bookshelf dimensions, fixed orientation, exact fit with zero cuts, clearance for a 3 mm blade, and reuse of an earlier sheet. [Engine tests](tests/engine.test.ts)

## Next.js designer

`npm test` passed all seven engine tests. `npm run test:rust`, `npm run typecheck`, and `npm run build` also passed.

Chrome 158 exercised the production build. At 600 mm, the screen showed six labeled panels on one sheet. At 700 mm, the four horizontal panels changed from 564 to 664 mm, the two sides stayed at 900 × 300 mm, and the layout used two sheets. Returning to 600 mm restored one sheet. All ten replay steps matched the engine’s direction, offset, source, and result dimensions. The six finished panels matched the parts list, Previous returned to the last cut, and changing an input reset playback.

At 20 mm bookshelf width, the width field explained that it must exceed the two side thicknesses and the sheet maps were withdrawn. Reducing the stock width to 400 mm produced the engine’s fit error while keeping the valid parts list. At 390 and 320 CSS pixels, the layout stacked without horizontal overflow. The sheet label key opened and replay controls stayed in place as cut results appeared.

## Interactive 3D studio

The production build passed `npm run test:studio` in Chrome 158.0.8127.37. With Chrome installed, start the app and run the test from a second terminal. It compares the UI against the TypeScript engine for the same inputs. [Browser checks](tests/studio.browser.mjs)

| Check | Observed result |
| --- | --- |
| Change width rapidly from 600 through 650 and 675 to 700 mm | The measured span between the projected side panels increased. The width ruler read 700 mm, the four horizontal pieces measured 664 × 300 mm, and the sheet count reached two. Returning to 600 mm restored the original six parts and one sheet. |
| Orbit, explode and reassemble | Pointer drag changed the projected location of the right side. Camera reset and reassembly each restored the original side-to-side span. The exploded sides moved apart and all six labels appeared. |
| Select from each view | Clicking the top board in the exploded scene selected Top in both the table and the sheet. Selecting Bottom on the sheet updated the model highlight. Selecting Shelf 2 in the parts list selected its laid-out panel. |
| Replay all ten cuts | Each displayed line had the engine's endpoints on the current source rectangle. Each instruction and result size matched. The second cut's two rectangles finished their animation separated along the split axis. The final table matched the six requested pieces. |
| Responsive and reduced motion | Chrome touch emulation at 390 and 320 CSS pixels showed stacked sections and no horizontal overflow. Reduced motion kept the separated result with no replay animation. |
| WebGL unavailable | The dimensioned drawing, input fields, parts and sheet plans stayed usable. A 700 mm width produced two sheets. |

`npm test` passed all seven engine tests. `npm run test:rust` passed the one-sheet, two-panel smoke test. `npm run typecheck` and `npm run build` passed.

## Basic and Improved planner comparison

`npm test` passed ten tests. The shared bookshelf demo verifies that Basic uses two sheets and Improved uses one, that reruns produce the same trees, and that the original Basic plan stays intact. Independent replay checks part identity, size, orientation, stock bounds and kerf. A 24-case grid across different bookshelf widths, shelf counts and kerfs checks that Improved never increases the sheet count. The empty plan, single-sheet plan and 700 mm example verify that the search returns Basic when it finds no improvement. [Engine tests](tests/engine.test.ts)

`npm run test:studio` passed against the production build in Chrome 158.0.8127.37. Load demo restored inputs, both measured runtimes and sheet counts appeared, and keyboard switching changed the layout and restarted the active replay. Selection followed the Top panel across both plans. All eight Improved cut instructions and resulting dimensions matched the engine, and the final replay table contained all six panels. Default inputs showed Same sheet count. The existing studio, mobile and WebGL fallback checks also passed.

`npm run test:rust`, `npm run typecheck` and `npm run build` passed. The earlier development benchmark measured 0.024 ms for Basic and 0.078 ms for Improved including Basic. The retained release run is below.

## Release verification

The 26 November 2026 run used an isolated source copy with its own installation and a freshly fetched Rust solver. The first clean install exposed an upstream-generated Cargo lock that was present only in the old cache. The release run installed the retained lock and built the unchanged solver with `--locked`. Tool versions and installation commands are in the checklist. The npm lock installs Next.js 16.4.6, React 19.3.1, Three.js 0.187.0, TypeScript 5.9.3 and Playwright Core 1.65.1. [Clean setup checklist](CLEAN_SETUP_CHECKLIST.md)

| Claim | Command | Observed outcome |
| --- | --- | --- |
| Locked npm install | `npm ci` | Passed with 36 installed packages. npm reported zero vulnerabilities. |
| Rust setup and smoke | `npm run setup:rust`, `npm run test:rust` | Pinned source and lock verified. One sheet, two fixed 400 × 300 parts, two cuts and 40% usage. [Harness](tests/gdrr-smoke.test.mjs) |
| Rust upstream unit checks | `cargo test --locked --manifest-path .gdrr-smoke/upstream/Cargo.toml --lib` | All seven tests passed against the same pinned checkout. |
| Planner geometry and fallback | `npm test` | All 10 tests passed. Replay checks source-rectangle identity, orientation, dimensions, inventory, stock bounds and lost kerf area. An emitted sheet must contain a panel. The fallback cases return the Basic object. [Engine tests](tests/engine.test.ts) · [Replay assertions](tests/support/replay.ts) |
| TypeScript, build and launch | `npm run typecheck`, `npm run build` | Passed. Both Next.js servers served the designer. |
| Live studio and replay | `npm run test:studio` | Passed in Chrome 158. The 600 → 700 → 600 mm resize used 1 → 2 → 1 sheets. Switching plans reset active replay and kept the panel highlight. Both default and Improved sequences replayed through all requested panels. An edit to 430 mm during Improved replay closed it and regenerated a two-sheet layout with Same sheet count. Mobile and WebGL fallback checks passed. [Browser tests](tests/studio.browser.mjs) |
| Table 1, Class 2, 20 items | `npm run reproduce:minimal` | 10 published and 10 observed bins across ten instances, with zero bin tolerance. All 200 items and 301 cuts replayed at zero kerf. **PARTIAL MATCH** for the protocol. [Config](reproduction/class02-020.config.json) · [Run log](reproduction/class02-020.observed.json) |
| App benchmark | `npm run --silent benchmark` | Matched identical stock, inventory, orientation and kerf. Basic used 2 sheets and 9 cuts at 0.023 ms median. Improved used 1 sheet and 8 cuts at 0.077 ms median including Basic. Both final plans passed independent replay. [Run log](reproduction/app-benchmark.observed.json) |

For the browser run, the production server command was `node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4130`. The test used `STUDIO_URL=http://127.0.0.1:4130`. The development launch used the equivalent `next dev` command on port 4131 and returned the designer with HTTP 200. Chrome checks were run on Windows x64.
