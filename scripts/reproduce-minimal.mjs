import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { arch, cpus, platform, release } from 'node:os';
import { resolve } from 'node:path';
import { replayGdrr, revision, root, runGdrr, upstream, verifyCheckout } from './gdrr.mjs';

const fixture = 'reproduction/class02-020.instances.json';
const configPath = 'reproduction/class02-020.config.json';
const runDir = '.gdrr-smoke/class02-020';
const load = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const save = (path, data) => writeFileSync(resolve(root, path), JSON.stringify(data, null, 2) + '\n');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const version = tool => execFileSync(tool, ['--version'], { encoding: 'utf8' }).trim();

verifyCheckout();
const instances = load(fixture);
const config = load(configPath);
assert.equal(instances.length, 10, 'Table 1 reports the sum of ten instances');
assert.equal(config.rotationAllowed, false);
mkdirSync(resolve(root, runDir), { recursive: true });

const runs = instances.map((instance, index) => {
  const name = `CLASS02_020_${String(index + 1).padStart(2, '0')}`;
  assert.equal(instance.Name, name);
  assert.deepEqual(instance.Objects, [{ Length: 30, Height: 30, Stock: null, Cost: 900 }]);
  assert.equal(instance.Items.reduce((sum, item) => sum + item.Demand, 0), 20);
  const input = `${runDir}/${name}.json`;
  const output = `${runDir}/${name}.solution.json`;
  save(input, instance);
  const { result, cliMs } = runGdrr(input, configPath, output);
  const replay = replayGdrr(result, instance);
  return {
    name,
    sourceFile: `${index + 51}.json`,
    statistics: result.Statistics,
    replayedPanels: replay.panels.length,
    replayedCuts: replay.cuts.length,
    cliMs,
  };
});
const expectedSheets = 10;
const actualSheets = runs.reduce((sum, run) => sum + run.statistics.NObjectsUsed, 0);
const report = {
  command: 'npm run reproduce:minimal',
  paper: 'arXiv:2508.19306v1 §5.2 Table 1, class 2 with 20 items',
  fixture,
  datasetRevision: 'e2e151cf241ab97d860f657cbfe515232e7096d7',
  fixtureCanonicalSha256: sha256(JSON.stringify(instances)),
  rustRevision: revision,
  cargoLockSha256: sha256(readFileSync(resolve(root, upstream, 'Cargo.lock'))),
  environment: { node: process.version, rustc: version('rustc'), cargo: version('cargo'), platform: platform(), arch: arch(), osRelease: release(), cpu: cpus()[0]?.model },
  config,
  kerf: 0,
  expectedSheets,
  actualSheets,
  toleranceSheets: 0,
  metricMatches: actualSheets === expectedSheets,
  status: actualSheets === expectedSheets ? 'PARTIAL MATCH' : 'NOT REPRODUCED',
  runs,
};
save(`${runDir}/results.json`, report);
console.log(JSON.stringify(report, null, 2));
assert.equal(actualSheets, expectedSheets, 'Table 1 aggregate differs. See the retained run results.');
