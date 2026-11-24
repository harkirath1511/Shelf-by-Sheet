# Shelf-by-Sheet

## Run the designer

Install the locked dependencies, then start the Next.js development server.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Drag to orbit the bookshelf, or focus the viewport and use the left and right arrow keys. Toggle **Exploded view** to separate the labeled panels. Select a panel in the model, parts list, or sheet to highlight it throughout the designer. Editing dimensions updates the basic planner immediately. **Start cut replay** follows its ordered cuts and identifies each workpiece.

The 3D scene loads separately from the controls. Browsers without WebGL 2 show the dimensioned drawing. Reduced-motion preferences apply to panel movement and replay. The local veneer texture is adapted from Rob Tuytel’s CC0 plywood material. [Poly Haven](https://polyhaven.com/a/plywood)

Use `npm test` for the engine tests, `npm run typecheck` for TypeScript, and `npm run build` for the production build. Run `npm run start` after building to serve it locally.

## Verify the studio in Chrome

With the app running and Google Chrome installed, run `npm run test:studio` from a second terminal. The browser test checks the 600 → 700 → 600 mm edit, orbit, exploded assembly, selection, every default cut, validation and mobile layout. Set `STUDIO_URL` to test a different local address and `STUDIO_CAPTURES` to save screenshots.

## Run the GDRR smoke test

From the repository root, fetch the authors’ pinned Rust solver into the ignored local cache. The smoke test uses Git, Rust/Cargo, and Node.js. It was verified with Rust/Cargo 1.91.1 and Node.js 26.10.0. The first build downloads Cargo dependencies.

```sh
git init --quiet .gdrr-smoke/upstream
git -C .gdrr-smoke/upstream fetch --depth 1 https://github.com/JeroenGar/gdrr-2bp.git 6531beebef5b04f856fbd2e39c8fa31f1d4858bc
git -C .gdrr-smoke/upstream checkout --detach 6531beebef5b04f856fbd2e39c8fa31f1d4858bc
node --test tests/gdrr-smoke.test.mjs
```

The test runs the Rust CLI on two fixed-orientation 400 × 300 mm panels and one 1,000 × 600 mm sheet. It checks that both panels fit without overlap and replays the exported cut tree at zero kerf. See [VERIFICATION.md](VERIFICATION.md) for the direct CLI command and observed cuts, and [REPRODUCTION_NOTES.md](REPRODUCTION_NOTES.md) for the solver’s provenance and the parts to port.
