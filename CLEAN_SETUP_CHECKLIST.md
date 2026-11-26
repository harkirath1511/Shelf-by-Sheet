# Clean setup and release checklist

## Initial release audit

The audit started from the current `main` worktree and its diff against `origin/main`. Existing changes contain the Basic and Improved comparison. GitHub shows `harkirath1511/Shelf-by-Sheet` as public with `main` as the default branch and no project license.

- [x] Inventory tracked and untracked release files. The larger tracked assets are the 565 KiB arXiv PDF and the 201 KiB plywood texture. Both have identifiable upstream sources.
- [x] Search release files for credential patterns, machine-specific paths, private hostnames and TODOs. The matches were third-party development templates. Existing Git history contains author contact metadata.
- [x] Record the project's license status and preserve the dataset and Paper2Code MIT notices. Credit the paper, image, and downloaded Rust solver. [Notices](THIRD_PARTY_NOTICES.md)
- [x] Audit dependency and runtime assumptions. The first clean install found the missing upstream Cargo lockfile. Setup now installs the retained lock before building with `--locked`. npm's lockfile resolves only public npm registry URLs.
- [x] Verify the paper comparison at the scope of the reported row and replay both app benchmark plans. [Experiment notes](REPRODUCTION_NOTES.md#table-1-minimal-reproduction) · [App benchmark](README.md#app-benchmark)
- [x] Execute setup and quality checks in an isolated copy with fresh dependencies. [Release verification](VERIFICATION.md#release-verification)
- [x] Review the release file list and confirm `origin/main` is the public GitHub destination. The annotated release tag is local until publication.

## From clone to the verified app

Use Git, Node.js 22.18 or newer, and npm. The environment exercised here used Windows x64, Git 2.47.0.windows.2, Node 26.10.0, npm 11.19.1, and Chrome 158.0.8127.37. The Rust checks used rustc and Cargo 1.91.1. On Windows with the MSVC Rust toolchain, install the Visual Studio Build Tools C++ workload for the linker. The first setup fetches packages, the pinned Rust source, and its crates.

```sh
git clone https://github.com/harkirath1511/Shelf-by-Sheet.git
cd Shelf-by-Sheet
npm ci
npm test
npm run typecheck
npm run build
npm run --silent benchmark
```

Launch the app with `npm run dev`, or with `npm run start` after the production build. Leave the server running on port 3000 and run the browser suite from a second terminal.

```sh
npm run test:studio
```

The app requires no secrets or environment file. With Chrome installed, the browser suite works with its default local URL. Set `STUDIO_URL` only if serving on a different address. `STUDIO_CAPTURES` is an optional screenshot directory.

## Smoke test and Table 1 reproduction

```sh
npm run setup:rust
npm run test:rust
npm run reproduce:minimal
```

Setup checks out the exact Rust GDRR revision and installs [the retained Cargo lock](reproduction/gdrr.Cargo.lock). The smoke test expects one sheet, two 400 × 300 panels, two guillotine cuts and 40% utilization. The Table 1 runner expects 10 sheets across 10 inputs and 200 fixed-orientation parts, all replayed at zero kerf. No external data download is required for this row. Other CLASS inputs remain at the source. [Class 2 fixture](reproduction/class02-020.instances.json) · [Config](reproduction/class02-020.config.json) · [Dataset and licensing](THIRD_PARTY_NOTICES.md#retained-fixture-data)

Full generated trees and the new results file are under `.gdrr-smoke/class02-020/`. [Recorded run](reproduction/class02-020.observed.json)

## Release gate

Before pushing, check `git status --short --branch`, `git diff --check`, `git log -1 --oneline`, `git remote -v` and `git show --stat v0.1.0`. Confirm the public destination, license decision, and files in the release tag.

After publication is approved, publish the local branch and annotated tag together.

```sh
git push --atomic origin main refs/tags/v0.1.0
```
