import assert from 'node:assert/strict';
import { arch, cpus, platform, release } from 'node:os';
import { generateBookshelfParts, improvedSearchSettings, improveCutPlan, planCuts } from '../src/engine.ts';
import { plannerDemo } from '../src/planner-demo.ts';
import { assertReplay } from './support/replay.ts';

const { dimensions, stock, kerfMm } = plannerDemo;
const parts = generateBookshelfParts(dimensions);
const warmups = 50;
const samples = 500;
const basicTimes = [];
const improvedTimes = [];
let basic;
let improved;
for (let run = 0; run < warmups + samples; run++) {
  const start = performance.now();
  basic = planCuts(parts, stock, kerfMm);
  const afterBasic = performance.now();
  improved = improveCutPlan(basic);
  const afterImproved = performance.now();
  if (run < warmups) continue;
  basicTimes.push(afterBasic - start);
  improvedTimes.push(afterImproved - start);
}

function median(times) {
  const ordered = [...times].sort((a, b) => a - b);
  const middle = ordered.length / 2;
  return Number(((ordered[middle - 1] + ordered[middle]) / 2).toFixed(3));
}

for (const plan of [basic, improved]) {
  assert.deepEqual(plan.stock, stock);
  assert.equal(plan.kerfMm, kerfMm);
  assertReplay(plan, parts);
}
assert.deepEqual([basic.sheetCount, improved.sheetCount], [2, 1]);

console.log(JSON.stringify({
  command: 'npm run --silent benchmark',
  environment: { node: process.version, platform: platform(), arch: arch(), osRelease: release(), cpu: cpus()[0]?.model },
  fixture: plannerDemo,
  orientation: 'fixed',
  improvedSearch: improvedSearchSettings,
  warmups,
  samples,
  improvedTimeIncludesBasic: true,
  results: {
    basic: { sheets: basic.sheetCount, cuts: basic.cuts.length, medianMs: median(basicTimes) },
    improved: { sheets: improved.sheetCount, cuts: improved.cuts.length, medianMs: median(improvedTimes) },
  },
  cutTreesVerified: true,
}, null, 2));
