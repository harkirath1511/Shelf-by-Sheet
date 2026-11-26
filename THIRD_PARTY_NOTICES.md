# Third-party notices

## Paper and image

- `paper/paper.pdf` is Gardeyn and Wauters' arXiv preprint of *A Goal-Driven Ruin and Recreate Heuristic for the 2D Variable-Sized Bin Packing Problem with Guillotine Constraints*. arXiv lists it under CC BY 4.0. The PDF is included unmodified. [arXiv:2508.19306v1](https://arxiv.org/abs/2508.19306v1) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- `public/materials/plywood.webp` is a cropped and color-adjusted version of Rob Tuytel's plywood texture. [Poly Haven, CC0](https://polyhaven.com/a/plywood)

## Downloaded solver

`npm run setup:rust` fetches Jeroen Gardeyn's MIT-licensed GDRR Rust release at commit `6531beebef5b04f856fbd2e39c8fa31f1d4858bc` and installs this project's retained Cargo dependency lockfile. The checkout includes the solver license. [Upstream license](https://github.com/JeroenGar/gdrr-2bp/blob/6531beebef5b04f856fbd2e39c8fa31f1d4858bc/LICENSE)

## Retained fixture data

`reproduction/class02-020.instances.json` groups ten Berkey–Wang CLASS inputs from Oliveira, Gamboa and Silva's OR-Datasets collection. The instance objects retain their source dimensions, item order and quantities. [Dataset source](https://github.com/Oscar-Oliveira/OR-Datasets/tree/e2e151cf241ab97d860f657cbfe515232e7096d7/Cutting-and-Packing/2D/Datasets/CLASS/json)

MIT License

Copyright (c) 2018 Óscar António Maia de Oliveira

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Paper2Code development skill

`.agents/skills/paper2code/` is the vendored development skill pinned by `skills-lock.json`. The app, tests and Rust runner run independently of the skill and its example notebooks. [Source at the pinned revision](https://github.com/PrathamLearnsToCode/paper2code/tree/96ba0796f558627d91471b88ffd9901ba0ef4e83/skills/paper2code)

MIT License

Copyright (c) 2025 paper2code contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
