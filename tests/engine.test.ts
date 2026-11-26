import assert from 'node:assert/strict';
import test from 'node:test';
import { generateBookshelfParts, improveCutPlan, planCuts } from '../src/engine.ts';
import type { Part } from '../src/engine.ts';
import { plannerDemo } from '../src/planner-demo.ts';
import { assertReplay } from './support/replay.ts';

const demo = { heightMm: 900, widthMm: 600, depthMm: 300, thicknessMm: 18, interiorShelves: 2 };
const stock = { widthMm: 1220, heightMm: 1220 };
const kerfMm = 3;
const expectedNames = [
  ['side-left', 'Left side'], ['side-right', 'Right side'], ['top', 'Top'],
  ['bottom', 'Bottom'], ['shelf-1', 'Shelf 1'], ['shelf-2', 'Shelf 2'],
];

for (const [widthMm, horizontalWidth, expectedSheets] of [[600, 564, 1], [700, 664, 2]]) {
  test(`${widthMm} mm bookshelf replays all six parts on ${expectedSheets} sheet(s)`, () => {
    const parts = generateBookshelfParts({ ...demo, widthMm });
    assert.deepEqual(parts.map(({ id, label }) => [id, label]), expectedNames);
    assert.deepEqual(parts.map((part) => [part.widthMm, part.heightMm]), [
      [900, 300], [900, 300], ...Array.from({ length: 4 }, () => [horizontalWidth, 300]),
    ]);
    const plan = planCuts(parts, stock, kerfMm);
    assert.equal(plan.sheetCount, expectedSheets);
    assert.deepEqual(planCuts(parts, stock, kerfMm), plan);
    assertReplay(plan, parts);
  });
}

test('open-backed bookshelf with zero shelves has four parts and rejects invalid dimensions', () => {
  assert.deepEqual(generateBookshelfParts({ ...demo, interiorShelves: 0 }).map((part) => part.id), [
    'side-left', 'side-right', 'top', 'bottom',
  ]);
  assert.throws(() => generateBookshelfParts({ ...demo, widthMm: 36 }), /width.*combined thickness/i);
  assert.throws(() => generateBookshelfParts({ ...demo, heightMm: 72 }), /height.*space/i);
  assert.throws(() => generateBookshelfParts({ ...demo, depthMm: 0 }), /depth.*positive/i);
  assert.throws(() => generateBookshelfParts({ ...demo, thicknessMm: NaN }), /thickness.*finite/i);
  assert.throws(() => generateBookshelfParts({ ...demo, interiorShelves: 1.5 }), /shelf count/i);
  assert.throws(() => generateBookshelfParts({ ...demo, interiorShelves: -1 }), /shelf count/i);
});

test('oversized part fails even if rotating it could fit', () => {
  const part = { id: 'wide', label: 'Wide panel', widthMm: 150, heightMm: 60 };
  assert.throws(
    () => planCuts([part], { widthMm: 100, heightMm: 200 }, kerfMm),
    /Wide panel.*150 × 60 mm.*cannot fit on an empty 100 × 200 mm sheet.*fixed orientation/,
  );
});

test('a panel matching its sheet exactly consumes no blade width', () => {
  const part = { ...stock, id: 'full', label: 'Full sheet panel' };
  const plan = planCuts([part], stock, kerfMm);
  assert.equal(plan.sheetCount, 1);
  assert.deepEqual(plan.sheets[0].tree, { type: 'part', part });
  assert.deepEqual(plan.cuts, []);
  assert.deepEqual(plan.sheets[0].offcuts, []);
  assertReplay(plan, [part]);
});

test('kerf prevents a zero-clearance fit and can consume the whole remainder of a cut', () => {
  const parts = ['a', 'b'].map((id) => ({ id, label: `Panel ${id}`, widthMm: 400, heightMm: 300 }));
  const tight = { widthMm: 800, heightMm: 300 };
  assert.equal(planCuts(parts, tight, 0).sheetCount, 1);
  assert.equal(planCuts(parts, tight, kerfMm).sheetCount, 2);
  const plan = planCuts(parts, { ...tight, widthMm: 803 }, kerfMm);
  assert.equal(plan.sheetCount, 1);
  assert.equal(plan.cuts.length, 1);
  assertReplay(plan, parts);

  const trimmed = planCuts([parts[0]], { ...tight, widthMm: 403 }, kerfMm);
  assert.equal(trimmed.cuts.length, 1);
  assert.equal(trimmed.cuts[0].far, null);
  assertReplay(trimmed, [parts[0]]);
  assert.throws(() => planCuts([parts[0]], { ...tight, widthMm: 402 }, kerfMm), /cannot fit/);
});

test('planner reuses an earlier sheet even after opening a second sheet', () => {
  const parts = [
    { id: 'a', label: 'A', widthMm: 80, heightMm: 60 },
    { id: 'b', label: 'B', widthMm: 70, heightMm: 60 },
    { id: 'c', label: 'C', widthMm: 60, heightMm: 37 },
  ];
  const plan = planCuts(parts, { widthMm: 100, heightMm: 100 }, kerfMm);
  assert.equal(plan.sheetCount, 2);
  assert.deepEqual(plan.sheets.map((sheet) => sheet.parts.map(({ part }) => part.id)), [['a', 'c'], ['b']]);
  assertReplay(plan, parts);
});

test('Improved saves a sheet on the bookshelf demo without changing the Basic plan', () => {
  const { dimensions, stock, kerfMm } = plannerDemo;
  const parts = generateBookshelfParts(dimensions);
  const basic = planCuts(parts, stock, kerfMm);
  const baseline = structuredClone(basic);
  assert.equal(basic.sheetCount, 2);

  const improved = improveCutPlan(basic);
  assert.equal(improved.sheetCount, 1);
  assert.deepEqual(improved, improveCutPlan(planCuts(parts, stock, kerfMm)));
  assert.deepEqual(basic, baseline);
  assert.deepEqual(improved.stock, stock);
  assert.equal(improved.kerfMm, kerfMm);
  assertReplay(basic, parts);
  assertReplay(improved, parts);
});

test('Improved returns the actual Basic plan when the search cannot save a sheet', () => {
  const parts = generateBookshelfParts({ ...demo, widthMm: 700 });
  const twoSheets = planCuts(parts, stock, kerfMm);
  assert.equal(twoSheets.sheetCount, 2);
  assert.equal(improveCutPlan(twoSheets), twoSheets);
  const empty = planCuts([], stock, kerfMm);
  assert.equal(improveCutPlan(empty), empty);
  const oneSheet = planCuts(generateBookshelfParts(demo), stock, kerfMm);
  assert.equal(improveCutPlan(oneSheet), oneSheet);
});

test('Improved never increases the sheet count and replay preserves fixed panel orientation', () => {
  for (const kerf of [0, 3]) {
    for (const widthMm of [400, 475, 600, 700]) {
      for (const interiorShelves of [0, 2, 5]) {
        const parts = generateBookshelfParts({ ...demo, widthMm, interiorShelves });
        const basic = planCuts(parts, { widthMm: 1220, heightMm: 610 }, kerf);
        const improved = improveCutPlan(basic);
        assert.ok(improved.sheetCount <= basic.sheetCount);
        assert.equal(improved.kerfMm, kerf);
        assertReplay(improved, parts);
      }
    }
  }
});
