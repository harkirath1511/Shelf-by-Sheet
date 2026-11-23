# Shelf-by-Sheet

## Run the GDRR smoke test

From the repository root, fetch the authors’ pinned Rust solver into the ignored local cache. The smoke test uses Git, Rust/Cargo, and Node.js. It was verified with Rust/Cargo 1.91.1 and Node.js 26.10.0. The first build downloads Cargo dependencies.

```sh
git init --quiet .gdrr-smoke/upstream
git -C .gdrr-smoke/upstream fetch --depth 1 https://github.com/JeroenGar/gdrr-2bp.git 6531beebef5b04f856fbd2e39c8fa31f1d4858bc
git -C .gdrr-smoke/upstream checkout --detach 6531beebef5b04f856fbd2e39c8fa31f1d4858bc
node --test tests/gdrr-smoke.test.mjs
```

The test runs the Rust CLI on two fixed-orientation 400 × 300 mm panels and one 1,000 × 600 mm sheet. It checks that both panels fit without overlap and replays the exported cut tree at zero kerf. See [VERIFICATION.md](VERIFICATION.md) for the direct CLI command and observed cuts, and [REPRODUCTION_NOTES.md](REPRODUCTION_NOTES.md) for the solver’s provenance and the parts to port.
