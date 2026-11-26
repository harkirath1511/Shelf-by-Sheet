import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { replayGdrr, root, runGdrr, verifyCheckout } from '../scripts/gdrr.mjs';

test('Rust GDRR packs and replays two 400 × 300 panels on one stock sheet', (t) => {
  verifyCheckout();
  const input = 'tests/fixtures/gdrr-two-panels.json';
  const config = 'tests/fixtures/gdrr-smoke-config.json';
  const temp = mkdtempSync(join(tmpdir(), 'shelf-gdrr-'));
  const output = join(temp, 'solution.json');
  t.after(() => {
    rmSync(output, { force: true });
    rmdirSync(temp);
  });

  const instance = JSON.parse(readFileSync(resolve(root, input), 'utf8'));
  const { result } = runGdrr(input, config, output);
  const { sheets, panels, cuts, usage } = replayGdrr(result, instance);
  assert.deepEqual([sheets, panels.length, cuts.length, usage], [1, 2, 2, 40]);
  t.diagnostic(`${sheets} sheet, ${panels.length} panels, ${cuts.length} guillotine cuts, ${usage}% utilization`);
});
