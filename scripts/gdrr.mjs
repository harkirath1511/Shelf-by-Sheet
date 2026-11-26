import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const upstream = '.gdrr-smoke/upstream';
export const upstreamUrl = 'https://github.com/JeroenGar/gdrr-2bp.git';
export const revision = '6531beebef5b04f856fbd2e39c8fa31f1d4858bc';
export const cargoLock = 'reproduction/gdrr.Cargo.lock';

export function verifySourceCheckout() {
  const status = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], {
    cwd: root, encoding: 'utf8',
  }).trim();
  assert.equal(status, revision, 'Run npm run setup:rust to fetch the pinned solver.');
  execFileSync('git', ['-C', upstream, 'diff', '--quiet', 'HEAD', '--'], { cwd: root });
}

export function verifyCheckout() {
  verifySourceCheckout();
  assert.deepEqual(
    readFileSync(resolve(root, upstream, 'Cargo.lock')),
    readFileSync(resolve(root, cargoLock)),
    'Run npm run setup:rust to restore the pinned Cargo dependency lock.',
  );
}

export function runGdrr(input, config, output) {
  const start = performance.now();
  execFileSync('cargo', [
    'run', '--locked', '--release', '--manifest-path', `${upstream}/Cargo.toml`, '--bin', 'gdrr_main',
    '--', input, config, output,
  ], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  return {
    result: JSON.parse(readFileSync(resolve(root, output), 'utf8')),
    cliMs: Math.round(performance.now() - start),
  };
}

// Paper §3. Convert ordered siblings into edge-to-edge cuts on each
// successive remainder. Upstream has no blade-width parameter.
export function replayGdrr(result, instance) {
  const demand = instance.Items.map(item => item.Demand);
  const stock = instance.Objects.map(object => object.Stock ?? Infinity);
  const cuts = [];
  const panels = [];
  let stockArea = 0;
  let panelArea = 0;

  function visit(node, rect) {
    assert.deepEqual([node.Length, node.Height], [rect.width, rect.height]);
    assert.ok(Array.isArray(node.Children));
    if (node.Type === 'Item') {
      const item = instance.Items[node.Item];
      assert.ok(item, 'known item type');
      assert.ok(demand[node.Item]-- > 0, 'item demand is not exceeded');
      assert.deepEqual([rect.width, rect.height], [item.Length, item.Height], 'fixed orientation');
      assert.equal(node.Children.length, 0);
      panels.push(rect);
      panelArea += rect.width * rect.height;
      return;
    }
    if (node.Type === 'Leftover') {
      assert.equal(node.Children.length, 0);
      return;
    }

    assert.equal(node.Type, 'Structure');
    assert.ok(['H', 'V'].includes(node.Orientation), 'guillotine cut orientation');
    const vertical = node.Orientation === 'V';
    const position = vertical ? 'x' : 'y';
    const dimension = vertical ? 'width' : 'height';
    const lengthField = vertical ? 'Length' : 'Height';
    const children = node.Children.filter(child => {
      assert.ok(Number.isInteger(child.Length) && child.Length >= 0);
      assert.ok(Number.isInteger(child.Height) && child.Height >= 0);
      if (child[lengthField] > 0) return true;
      assert.equal(child.Type, 'Leftover', 'zero-area markers are offcuts');
      visit(child, { ...rect, [dimension]: 0 });
      return false;
    });
    assert.ok(children.length > 0, 'structure has a positive-size child');
    let remaining = rect;
    for (const child of children.slice(0, -1)) {
      const offset = child[lengthField];
      assert.ok(offset > 0 && offset < remaining[dimension], 'cut inside the live rectangle');
      const coordinate = remaining[position] + offset;
      const line = vertical
        ? [[coordinate, remaining.y], [coordinate, remaining.y + remaining.height]]
        : [[remaining.x, coordinate], [remaining.x + remaining.width, coordinate]];
      cuts.push({ rectangle: remaining, offset, line });
      visit(child, { ...remaining, [dimension]: offset });
      remaining = { ...remaining, [position]: coordinate, [dimension]: remaining[dimension] - offset };
    }
    visit(children.at(-1), remaining);
  }

  for (const pattern of result.CuttingPatterns) {
    const object = instance.Objects[pattern.Object];
    assert.ok(object, 'known stock type');
    assert.ok(stock[pattern.Object]-- > 0, 'stock is not exceeded');
    stockArea += object.Length * object.Height;
    const previousPanels = panels.length;
    visit(pattern.Root, { x: 0, y: 0, width: object.Length, height: object.Height });
    assert.ok(panels.length > previousPanels, 'a counted sheet contains a requested part');
  }
  assert.ok(demand.every(remaining => remaining === 0), 'all demand reproduced by replay');
  assert.equal(result.Statistics.NObjectsUsed, result.CuttingPatterns.length);
  assert.equal(result.Statistics.PartAreaIncludedPct, 100);
  const usage = 100 * panelArea / stockArea;
  assert.ok(Math.abs(result.Statistics.UsagePct - usage) <= 0.0001, 'reported utilization matches replay');
  return { sheets: result.CuttingPatterns.length, panels, cuts, usage };
}
