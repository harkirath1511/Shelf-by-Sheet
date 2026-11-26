# Shelf by Sheet

Shelf by Sheet is a Next.js and TypeScript bookshelf designer that turns editable dimensions into a parts list, plywood layouts, and an interactive sequence of edge-to-edge cuts.

The project is an independent adaptation of Jeroen Gardeyn and Tony Wauters, *A Goal-Driven Ruin and Recreate Heuristic for the 2D Variable-Sized Bin Packing Problem with Guillotine Constraints*, European Journal of Operational Research 301(2), 432–444 (2022). [arXiv preprint](https://arxiv.org/abs/2508.19306v1) · [Journal DOI](https://doi.org/10.1016/j.ejor.2021.11.031)

## 60-second quick start

Install Git, Node.js 22.18 or newer, and npm. The release checks used Node **26.10.0** and npm **11.19.1**. Browser tests require installed Google Chrome. The separate paper tests require Rust and Cargo, a native linker, and network access for the first setup.

```sh
git clone https://github.com/harkirath1511/Shelf-by-Sheet.git
cd Shelf-by-Sheet
npm ci
npm run dev
```

1. Open the designer. The default 900 mm high × 600 mm wide × 300 mm deep bookshelf uses 18 mm plywood and has two interior shelves. It needs two 900 × 300 mm sides and four 564 × 300 mm horizontal panels. On 1,220 × 1,220 mm stock with 3 mm kerf, Basic uses one sheet. [localhost:3000](http://localhost:3000)
2. Change **Width** from 600 to 700 mm. The shelf widens, horizontal panels become 664 × 300 mm, and the plan changes to two sheets. Drag to orbit the assembly or focus it and use the arrow keys. Toggle **Exploded view** and select a board to highlight it across the model, parts list, and plan.
3. Click **Load demo** beside the plywood plan to load the one-sheet savings fixture. Start cut replay, advance a cut, and switch from **Basic** to **Improved**. The layout switches and active replay restarts at cut one. Follow the highlighted cut line and its edge measurement through to the finished parts.

The direct engine example is `npm run --silent benchmark`, which runs the same fixture as **Load demo**, checks both cutting sequences, and prints counts and timings.

## How it works

Bookshelf dimensions generate one labeled part for each physical panel. The planner puts each panel in a guillotine cut tree whose leaves are parts or offcuts. A parent-before-child replay produces sheet coordinates, live rectangles, and the ordered cuts. The UI draws these results and uses stable part IDs to link selection across views. [Engine](src/engine.ts) · [Designer](src/app/designer.tsx)

- **Basic** sorts parts by width and height, uses the first offcut that fits, and opens a sheet when needed. It makes the horizontal cut first when both cuts are needed.
- **Improved** is a simplified adaptation of §4. It starts from Basic, removes the least-used sheet, and tries to fit its displaced panels into the remaining sheets. Retries can discard cut subtrees to free larger rectangles and vary the insertion order and first cut direction. The search uses a fixed seed and up to 48 attempts. A candidate must use fewer sheets and replay to the original inventory. Otherwise both options use the Basic plan and show **Same sheet count**. [Paper §4](https://arxiv.org/html/2508.19306v1#S4)

The app models open-backed cases with rectangular panels, millimeter dimensions, a single stock size per job, fixed part orientation, and a uniform blade width. The full blade band must fit inside the cut rectangle. The viewer uses WebGL 2 for 3D and falls back to a dimensioned drawing when WebGL 2 is unavailable. Variable sheet sizes, part rotation, paper insertion scoring and blinks, late-acceptance search, and parallel workers are outside the app’s scope. The heuristic can miss a feasible lower sheet count. [Paper specification](PAPER_SPEC.md) · [Assumptions and deviations](REPRODUCTION_NOTES.md)

## Tests, evaluation, and reproduction

```sh
npm test
npm run typecheck
npm run build
npm run --silent benchmark
npm run setup:rust
npm run test:rust
npm run reproduce:minimal
```

After building, run `npm run start` and then `npm run test:studio` from another terminal. No environment variables are required. Set `STUDIO_URL` for a different local address or `STUDIO_CAPTURES` to save screenshots. The clean setup checklist covers installation, the platform tools, and the release sequence. [Clean setup checklist](CLEAN_SETUP_CHECKLIST.md) · [Verification results](VERIFICATION.md)

### Paper reproduction status

| Paper result | Published | Observed | Status | Evidence |
| --- | ---: | ---: | --- | --- |
| §5.2, Table 1, Class 2, 20 items, ten instances | 10 bins total | 10 bins total | **PARTIAL MATCH** | [Config](reproduction/class02-020.config.json) · [Per-instance results](reproduction/class02-020.observed.json) |

The observed aggregate matches exactly and all 200 requested pieces replayed at zero kerf. The authors’ public Rust solver used one worker and a 1,000-iteration cap. The paper used a Java implementation with eight workers and a 600-second budget. This check covers one full row of Table 1. The other rows and the original runtime experiment are outside this run. The ten inputs come from the paper’s cited CLASS collection, and no full dataset download is needed. [Experiment notes](REPRODUCTION_NOTES.md#table-1-minimal-reproduction)

### App benchmark

**Load demo** sets a 480 mm high × 400 mm wide × 300 mm deep bookshelf with two interior shelves and 18 mm plywood. Both planners use two 480 × 300 mm sides, four 364 × 300 mm horizontals, 1,220 × 610 mm stock, and 3 mm kerf. Improved fits one side and two horizontal panels in each of two rows on one sheet.

| Planner | Sheets | Cuts | Median runtime |
| --- | ---: | ---: | ---: |
| Basic | 2 | 9 | 0.023 ms |
| Improved | 1 | 8 | 0.077 ms |

These medians cover 500 measurements after 50 warmups on Windows x64 with Node 26.10.0 and an Intel Core i5-12450H. Improved’s time includes Basic. The search uses seed `0x6d2b79f5` and at most 48 attempts. Both cut trees and part inventories passed replay. [Run record](reproduction/app-benchmark.observed.json)

## Repository structure

| Path | Role |
| --- | --- |
| `src/engine.ts`, `src/planner-demo.ts` | Part generation, planners, cut-tree replay, and shared demo inputs |
| `src/app/`, `public/materials/` | Next.js studio, 3D assembly, sheet diagrams, and plywood texture |
| `tests/` | Engine, Rust smoke, and browser checks, plus the app benchmark |
| `scripts/`, `reproduction/` | Pinned Rust setup, paper experiment, small fixtures, and measured results |
| `paper/`, `.agents/skills/paper2code/` | Reference preprint and optional development skill |

## License and attribution

Shelf by Sheet currently has no project-level software license. The included preprint uses CC BY 4.0, the plywood texture is CC0, and the bundled Paper2Code skill and retained CLASS data have MIT notices. The separate Rust solver is fetched from its MIT-licensed source. [Third-party notices](THIRD_PARTY_NOTICES.md)
