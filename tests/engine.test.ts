import assert from 'node:assert/strict';
import test from 'node:test';
import { generateBookshelfParts, planCuts, replayCutTree } from '../src/engine.ts';
import type { CutPlan, Part, Rectangle } from '../src/engine.ts';

const demo = { heightMm: 900, widthMm: 600, depthMm: 300, thicknessMm: 18, interiorShelves: 2 };
const stock = { widthMm: 1220, heightMm: 1220 };
const kerfMm = 3;
const expectedNames = [
  ['side-left', 'Left side'], ['side-right', 'Right side'], ['top', 'Top'],
  ['bottom', 'Bottom'], ['shelf-1', 'Shelf 1'], ['shelf-2', 'Shelf 2'],
];

function area(rectangle: Rectangle): number {
  return rectangle.widthMm * rectangle.heightMm;
}

// Replay the emitted operations independently of the engine's splitter and
// reject cuts of stale rectangles, gaps other than kerf, and unexpected leaves.
function assertReplay(plan: CutPlan, requested: readonly Part[]): void {
  const finished: Part[] = [];
  assert.equal(plan.sheetCount, plan.sheets.length);
  assert.deepEqual(plan.cuts, plan.sheets.flatMap((sheet) => sheet.cuts));

  for (const sheet of plan.sheets) {
    assert.deepEqual(replayCutTree(sheet.tree, plan.stock, plan.kerfMm, sheet.id), {
      parts: sheet.parts, cuts: sheet.cuts, offcuts: sheet.offcuts,
    });
    const rootId = sheet.cuts[0]?.source.id ?? sheet.parts[0]?.rectangle.id;
    assert.ok(rootId);
    const root = { id: rootId, xMm: 0, yMm: 0, ...plan.stock };
    const live = new Map([[rootId, root]]);
    const usedIds = new Set([rootId]);
    let bladeArea = 0;
    for (const { sheetId, source, direction, offsetMm, kerfMm, near, far } of sheet.cuts) {
      assert.equal(sheetId, sheet.id);
      assert.equal(kerfMm, plan.kerfMm);
      assert.ok(live.has(source.id), `cut source ${source.id} must still exist`);
      assert.deepEqual(source, live.get(source.id));
      assert.ok(offsetMm > 0);
      live.delete(source.id);

      const [along, across, origin] = direction === 'vertical'
        ? ['widthMm', 'heightMm', 'xMm'] as const
        : ['heightMm', 'widthMm', 'yMm'] as const;
      const farSize = source[along] - offsetMm - kerfMm;
      assert.ok(farSize >= 0);
      assert.deepEqual(near, { ...source, id: near.id, [along]: offsetMm });
      assert.equal(near[across], source[across]);
      if (farSize === 0) {
        assert.equal(far, null);
      } else {
        assert.ok(far);
        assert.deepEqual(far, {
          ...source, id: far.id, [along]: farSize, [origin]: source[origin] + offsetMm + kerfMm,
        });
      }
      const removedArea = kerfMm * source[across];
      assert.equal(area(source), area(near) + (far ? area(far) : 0) + removedArea);
      bladeArea += removedArea;
      for (const region of far ? [near, far] : [near]) {
        assert.ok(!usedIds.has(region.id), 'every result rectangle has a fresh identity');
        usedIds.add(region.id);
        live.set(region.id, region);
      }
    }

    const leaves = [...sheet.parts.map(({ rectangle }) => rectangle), ...sheet.offcuts];
    assert.equal(live.size, leaves.length);
    assert.equal(area(root), leaves.reduce((sum, leaf) => sum + area(leaf), bladeArea));
    for (const leaf of leaves) {
      assert.deepEqual(live.get(leaf.id), leaf);
      assert.ok(live.delete(leaf.id));
      assert.ok(leaf.xMm >= 0 && leaf.xMm + leaf.widthMm <= root.widthMm);
      assert.ok(leaf.yMm >= 0 && leaf.yMm + leaf.heightMm <= root.heightMm);
    }
    for (const { part, rectangle } of sheet.parts) {
      assert.equal(rectangle.widthMm, part.widthMm);
      assert.equal(rectangle.heightMm, part.heightMm);
      finished.push(part);
    }
  }
  const byId = (a: Part, b: Part) => a.id.localeCompare(b.id);
  assert.deepEqual(finished.sort(byId), [...requested].sort(byId));
}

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
