import assert from 'node:assert/strict';
import { replayCutTree } from '../../src/engine.ts';
import type { CutPlan, Part, Rectangle } from '../../src/engine.ts';

function area(rectangle: Rectangle): number {
  return rectangle.widthMm * rectangle.heightMm;
}

// Replay the emitted operations independently of the engine's splitter and
// reject cuts of stale rectangles, gaps other than kerf, and unexpected leaves.
export function assertReplay(plan: CutPlan, requested: readonly Part[]): void {
  const finished: Part[] = [];
  assert.equal(plan.sheetCount, plan.sheets.length);
  assert.deepEqual(plan.cuts, plan.sheets.flatMap((sheet) => sheet.cuts));

  for (const sheet of plan.sheets) {
    assert.ok(sheet.parts.length > 0, 'an emptied sheet is released');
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
