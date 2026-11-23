import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('../', import.meta.url));
const upstream = '.gdrr-smoke/upstream';
const revision = '6531beebef5b04f856fbd2e39c8fa31f1d4858bc';

// Paper §3: siblings tile their parent along its cut axis. Replay each
// boundary against the remaining rectangle in the exported sibling order.
function replay(node, rect, cuts, panels) {
  assert.deepEqual([node.Length, node.Height], [rect.width, rect.height]);
  assert.ok(Array.isArray(node.Children));

  if (node.Type !== 'Structure') {
    assert.equal(node.Children.length, 0);
    if (node.Type === 'Item') {
      assert.equal(node.Item, 0, 'fixture part type');
      panels.push(rect);
    } else {
      assert.equal(node.Type, 'Leftover');
    }
    return;
  }

  assert.ok(['H', 'V'].includes(node.Orientation), 'guillotine cut orientation');
  const vertical = node.Orientation === 'V';
  const position = vertical ? 'x' : 'y';
  const dimension = vertical ? 'width' : 'height';
  const lengthField = vertical ? 'Length' : 'Height';
  let remaining = rect;
  const children = node.Children.filter((child) => {
    assert.ok(Number.isInteger(child.Length) && child.Length >= 0);
    assert.ok(Number.isInteger(child.Height) && child.Height >= 0);
    if (child[lengthField] > 0) return true;
    // The Rust serializer can retain zero-width/height leftover markers.
    // They occupy no space and require no physical cut.
    assert.equal(child.Type, 'Leftover');
    replay(child, { ...rect, [dimension]: 0 }, cuts, panels);
    return false;
  });
  assert.ok(children.length > 0, 'structure has a positive-size child');

  for (const child of children.slice(0, -1)) {
    const offset = child[lengthField];
    assert.ok(offset > 0 && offset < remaining[dimension], 'cut inside current rectangle');
    const coordinate = remaining[position] + offset;
    const line = vertical
      ? [[coordinate, remaining.y], [coordinate, remaining.y + remaining.height]]
      : [[remaining.x, coordinate], [remaining.x + remaining.width, coordinate]];
    cuts.push({ rectangle: remaining, offset, line });
    replay(child, { ...remaining, [dimension]: offset }, cuts, panels);
    remaining = {
      ...remaining,
      [position]: coordinate,
      [dimension]: remaining[dimension] - offset,
    };
  }
  replay(children.at(-1), remaining, cuts, panels);
}

test('Rust GDRR packs and replays two 400 × 300 panels on one stock sheet', (t) => {
  const checkout = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  assert.equal(checkout, revision, 'see README for the pinned upstream checkout');
  execFileSync('git', ['-C', upstream, 'diff', '--quiet', 'HEAD', '--'], { cwd: root });

  const temp = mkdtempSync(join(tmpdir(), 'shelf-gdrr-'));
  const output = join(temp, 'solution.json');
  t.after(() => {
    rmSync(output, { force: true });
    rmdirSync(temp);
  });
  const run = spawnSync('cargo', [
    'run', '--release', '--manifest-path', `${upstream}/Cargo.toml`, '--bin', 'gdrr_main',
    '--', 'tests/fixtures/gdrr-two-panels.json', 'tests/fixtures/gdrr-smoke-config.json', output,
  ], { cwd: root, encoding: 'utf8' });
  if (run.error) throw run.error;
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);

  const result = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(result.CuttingPatterns.length, 1, 'one sheet used');
  assert.equal(result.Statistics.PartAreaIncludedPct, 100, 'solver reports complete demand');
  const [pattern] = result.CuttingPatterns;
  assert.equal(pattern.Object, 0, 'fixture stock type');
  const sheet = { x: 0, y: 0, width: 1000, height: 600 };
  const cuts = [];
  const panels = [];
  replay(pattern.Root, sheet, cuts, panels);

  assert.ok(cuts.length > 0, 'cut tree yields physical cuts');
  assert.equal(panels.length, 2);
  for (const { x, y, width, height } of panels) {
    assert.deepEqual([width, height], [400, 300], 'fixed part orientation');
    assert.ok(x >= 0 && y >= 0 && x + width <= sheet.width && y + height <= sheet.height);
  }
  const [a, b] = panels;
  assert.ok(
    a.x + a.width <= b.x || b.x + b.width <= a.x ||
    a.y + a.height <= b.y || b.y + b.height <= a.y,
    'panel interiors do not overlap',
  );
  const usage = 100 * panels.reduce((area, part) => area + part.width * part.height, 0)
    / (sheet.width * sheet.height);
  assert.equal(result.Statistics.UsagePct, usage);
  t.diagnostic(`1 sheet, ${panels.length} panels, ${cuts.length} guillotine cuts, ${usage}% utilization`);
});
