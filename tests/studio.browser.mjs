import { strict as assert } from 'node:assert';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { generateBookshelfParts, improveCutPlan, planCuts } from '../src/engine.ts';
import { plannerDemo } from '../src/planner-demo.ts';

const base = process.env.STUDIO_URL || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
async function capture(view, name) {
  if (!process.env.STUDIO_CAPTURES) return;
  await mkdir(process.env.STUDIO_CAPTURES, { recursive: true });
  await view.screenshot({ path: join(process.env.STUDIO_CAPTURES, name + '.png') });
}
const chrome = browser.version();
const errors = [];
const number = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 12 });
const format = (value) => number.format(value);
const dimensions = { heightMm: 900, depthMm: 300, thicknessMm: 18, interiorShelves: 2 };
const stock = { widthMm: 1220, heightMm: 1220 };
const size = (part) => `${format(part.widthMm)} × ${format(part.heightMm)}`;

function monitor(page) {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
}

async function verifyTable(table, parts) {
  const rows = await table.locator('tbody tr').evaluateAll((elements) => elements.map((row) => [row.dataset.partId, ...Array.from(row.cells, (cell) => cell.textContent)]));
  const expected = parts.map((part) => [part.id, part.label, size(part), '1']);
  assert.deepEqual(rows.sort(), expected.sort());
}

async function verifyPlan(page, width, sheetCount) {
  const parts = generateBookshelfParts({ ...dimensions, widthMm: width });
  await page.getByRole('group', { name: new RegExp(`Open-backed bookshelf, 900 mm tall, ${width} mm wide`) }).waitFor();
  await page.getByText(new RegExp(`^${sheetCount} sheets? needed`)).waitFor();
  await verifyTable(page.getByRole('table', { name: 'Bookshelf parts' }), parts);
  assert.equal(await page.locator('.sheet-card').count(), sheetCount);
  assert.deepEqual((await page.locator('.sheet-part').evaluateAll((nodes) => nodes.map((n) => [n.dataset.partId, n.querySelector('text').textContent]))).sort(), parts.map((part) => [part.id, part.label]).sort());
  return parts;
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  monitor(page);
  await page.goto(base, { waitUntil: 'networkidle' });
  const width = page.getByRole('spinbutton', { name: 'Width', exact: true });
  assert.equal(await width.inputValue(), '600');
  const original = await verifyPlan(page, 600, 1);
  await page.getByText('Same sheet count', { exact: true }).waitFor();
  const explode = page.getByRole('button', { name: 'Exploded view' });
  await page.waitForFunction(() => Boolean(document.querySelector('.model-tag')?.getAttribute('transform')));
  const anchor = id => page.locator(`[data-anchor="${id}"]`);
  const point = id => anchor(id).evaluate(g => {
    const m = g.getCTM();
    return [m.e, m.f];
  });
  // Wait for projected mesh anchors to settle before comparing their geometry.
  async function settle() {
    await page.evaluate(() => new Promise((resolve, reject) => {
      const deadline = performance.now() + 10000;
      let stable = 0, last = '';
      function sample() {
        if (performance.now() > deadline) { reject(new Error('Projected boards did not settle')); return; }
        const points = Array.from(document.querySelectorAll('[data-anchor]'), el => el.getAttribute('transform')).join();
        stable = last === points ? stable + 1 : 0;
        last = points;
        if (stable > 3) resolve(); else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }));
  }
  const span = async () => (await point('side-right'))[0] - (await point('side-left'))[0];
  await settle();
  const initialSpan = await span();
  assert.ok(initialSpan > 50);
  await capture(page, 'studio');
  await explode.click();
  await settle();
  assert.equal(await explode.getAttribute('aria-pressed'), 'true');
  assert.ok(await span() > initialSpan + 10, 'side panels moved apart');
  const canvas = await page.locator('.model-host canvas').boundingBox();
  const top = await point('top');
  await page.mouse.click(canvas.x + top[0], canvas.y + top[1]);
  await page.locator('.selected-info').filter({ hasText: 'Top' }).waitFor();
  assert.equal(await page.locator('.parts-list [data-part-id="top"] button').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.sheet-part[data-part-id="top"]').getAttribute('aria-pressed'), 'true');
  await capture(page, 'exploded');
  await page.locator('.sheet-part[data-part-id="bottom"]').click();
  assert.equal(await anchor('bottom').locator('rect').getAttribute('class'), 'active');
  await page.locator('.parts-list [data-part-id="shelf-2"] button').click();
  assert.equal(await page.locator('.sheet-part[data-part-id="shelf-2"]').getAttribute('aria-pressed'), 'true');
  await page.locator('.studio-stage').scrollIntoViewIfNeeded();
  await explode.click();
  await settle();
  assert.ok(Math.abs(await span() - initialSpan) < .3);
  const board = await page.locator('.model-host canvas').boundingBox();
  const cx = board.x + board.width / 2, cy = board.y + board.height / 2;
  const beforeOrbit = await point('side-right');
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 90, cy + 14, { steps: 6 });
  await page.mouse.up();
  await settle();
  const afterOrbit = await point('side-right');
  assert.ok(Math.hypot(afterOrbit[0] - beforeOrbit[0], afterOrbit[1] - beforeOrbit[1]) > 6, `drag moved the projected right side from ${beforeOrbit} to ${afterOrbit}`);
  await page.getByRole('button', { name: 'Reset camera view' }).click();
  await settle();
  assert.ok(Math.abs(await span() - initialSpan) < .3);
  await width.fill('650');
  await width.fill('675');
  await width.fill('700');
  const wider = await verifyPlan(page, 700, 2);
  await settle();
  assert.ok(await span() > initialSpan + 8, 'latest dimensions widened the model');
  assert.equal(await page.locator('.ruler text').nth(1).textContent(), '700 mm');
  assert.deepEqual(wider.map((part) => part.widthMm), [900, 900, 664, 664, 664, 664]);
  await width.fill('600');
  assert.deepEqual(await verifyPlan(page, 600, 1), original);

  const plan = planCuts(original, stock, 3);
  await page.getByRole('button', { name: 'Start cut replay' }).click();
  const replay = page.getByRole('region', { name: 'Cut replay' });
  const next = replay.getByRole('button', { name: 'Next cut', exact: true });
  const previous = replay.getByRole('button', { name: 'Previous', exact: true });
  assert.ok(await previous.isDisabled());
  for (const [i, cut] of plan.cuts.entries()) {
    await replay.getByText(`Cut ${i + 1} of ${plan.cuts.length}`, { exact: true }).waitFor();
    const direction = cut.direction === 'horizontal' ? 'Horizontal' : 'Vertical';
    const edge = cut.direction === 'horizontal' ? 'top' : 'left';
    assert.equal(await replay.locator('.instruction').textContent(), `${direction} cut, ${format(cut.offsetMm)} mm from the ${edge} edge.`);
    assert.ok((await replay.locator('.replay-source').first().textContent()).includes(size(cut.source)));
    const scale = 280 / Math.max(cut.source.widthMm, cut.source.heightMm);
    const endpoints = await replay.locator('.cut-line').evaluate(line =>
      ['x1', 'y1', 'x2', 'y2'].map(attr => Number(line.getAttribute(attr))));
    const offset = cut.offsetMm * scale;
    assert.deepEqual(endpoints, cut.direction === 'vertical'
      ? [offset, 0, offset, cut.source.heightMm * scale]
      : [0, offset, cut.source.widthMm * scale, offset]);
    await next.click();
    await replay.getByRole('heading', { name: `After cut ${i + 1}`, exact: true }).waitFor();
    assert.deepEqual(await replay.locator('.result-pieces li span').allTextContents(), [cut.near, cut.far].filter(Boolean).map((part) => `${size(part)} mm`));
    if (i === 1) {
      const results = replay.locator('.replay-result .cut-piece');
      const translations = await results.evaluateAll(async elements => {
        await Promise.all(elements.flatMap(el => el.getAnimations().map(animation => animation.finished)));
        return elements.map(el => {
          const { e, f } = new DOMMatrix(getComputedStyle(el).transform);
          return [e, f];
        });
      });
      assert.deepEqual(translations, cut.direction === 'vertical' ? [[-5, 0], [5, 0]] : [[0, -5], [0, 5]]);
      await capture(replay, 'cut-replay');
    }
  }
  await replay.getByText(`${plan.cuts.length} of ${plan.cuts.length} cuts complete`, { exact: true }).waitFor();
  assert.ok(await next.isDisabled());
  await verifyTable(replay.getByRole('table', { name: 'Finished panels' }), original);
  await previous.click();
  await replay.getByText(`Cut ${plan.cuts.length} of ${plan.cuts.length}`, { exact: true }).waitFor();
  await next.click();

  await width.fill('20');
  await page.getByText(/width must exceed the combined thickness/i).waitFor();
  assert.equal(await width.getAttribute('aria-invalid'), 'true');
  await page.getByText('No valid plan for these values').waitFor();
  assert.equal(await replay.count(), 0);
  assert.equal(await page.locator('.sheet-card').count(), 0);
  await width.fill('600');
  await verifyPlan(page, 600, 1);
  await page.getByRole('button', { name: 'Start cut replay' }).click();
  await replay.getByText('Cut 1 of 10', { exact: true }).waitFor();
  const stockWidth = page.getByRole('spinbutton', { name: 'Stock width' });
  await stockWidth.fill('400');
  await page.getByText(/cannot fit on an empty 400/).waitFor();
  assert.equal(await replay.count(), 0);
  await verifyTable(page.getByRole('table', { name: 'Bookshelf parts' }), original);
  console.log(`Chrome ${chrome} desktop: six parts, 1→2→1 sheets; all ${plan.cuts.length} cuts matched engine, results verified, Previous and input reset work, inline bookshelf and stock fit errors shown.`);

  await page.getByRole('button', { name: 'Load demo', exact: true }).click();
  const demoParts = generateBookshelfParts(plannerDemo.dimensions);
  const demoBasic = planCuts(demoParts, plannerDemo.stock, plannerDemo.kerfMm);
  const demoImproved = improveCutPlan(demoBasic);
  const comparison = page.getByRole('group', { name: 'Compare planners' });
  const basicOption = comparison.getByRole('radio', { name: /^Basic 2 sheets · (?:<)?\d+\.\d{2} ms$/ });
  const improvedOption = comparison.getByRole('radio', { name: /^Improved 1 sheet · (?:<)?\d+\.\d{2} ms$/ });
  await comparison.getByText('1 sheet saved', { exact: true }).waitFor();
  assert.ok(await basicOption.isChecked());
  assert.equal(await width.inputValue(), '400');
  assert.equal(await stockWidth.inputValue(), '1220');
  assert.equal(await page.getByRole('spinbutton', { name: 'Stock length', exact: true }).inputValue(), '610');
  assert.equal(await page.locator('.sheet-card').count(), 2);
  await page.locator('.parts-list [data-part-id="top"] button').click();
  await page.getByRole('button', { name: 'Start cut replay' }).click();
  await next.click();
  await replay.getByText(`Cut 2 of ${demoBasic.cuts.length}`, { exact: true }).waitFor();
  await basicOption.press('ArrowRight');
  assert.ok(await improvedOption.isChecked());
  await replay.getByText(`Cut 1 of ${demoImproved.cuts.length}`, { exact: true }).waitFor();
  assert.ok(await previous.isDisabled());
  assert.equal(await page.locator('.sheet-card').count(), 1);
  assert.equal(await page.locator('.sheet-part[data-part-id="top"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await anchor('top').locator('rect').getAttribute('class'), 'active');
  for (const [i, cut] of demoImproved.cuts.entries()) {
    await replay.getByText(`Cut ${i + 1} of ${demoImproved.cuts.length}`, { exact: true }).waitFor();
    const direction = cut.direction === 'horizontal' ? 'Horizontal' : 'Vertical';
    const edge = cut.direction === 'horizontal' ? 'top' : 'left';
    assert.equal(await replay.locator('.instruction').textContent(),
      `${direction} cut, ${format(cut.offsetMm)} mm from the ${edge} edge.`);
    assert.ok((await replay.locator('.replay-source').first().textContent()).includes(size(cut.source)));
    await next.click();
    assert.deepEqual(await replay.locator('.result-pieces li span').allTextContents(),
      [cut.near, cut.far].filter(Boolean).map(part => `${size(part)} mm`));
  }
  await verifyTable(replay.getByRole('table', { name: 'Finished panels' }), demoParts);
  assert.ok(await next.isDisabled());
  await improvedOption.press('ArrowLeft');
  assert.ok(await basicOption.isChecked());
  await replay.getByText(`Cut 1 of ${demoBasic.cuts.length}`, { exact: true }).waitFor();
  assert.equal(await page.locator('.sheet-card').count(), 2);
  await capture(comparison, 'planner-comparison');
  await basicOption.press('ArrowRight');
  await replay.getByText(`Cut 1 of ${demoImproved.cuts.length}`, { exact: true }).waitFor();
  await next.click();
  await width.fill('430');
  await comparison.getByText('Same sheet count', { exact: true }).waitFor();
  assert.equal(await replay.count(), 0);
  assert.equal(await page.locator('.sheet-card').count(), 2);
  await verifyTable(page.getByRole('table', { name: 'Bookshelf parts' }),
    generateBookshelfParts({ ...plannerDemo.dimensions, widthMm: 430 }));
  await page.getByRole('button', { name: 'Start cut replay' }).click();
  await replay.getByText('Cut 1 of 9', { exact: true }).waitFor();
  console.log('Planner demo: Load demo restored settings, both counts and timings appeared, radio switching reset replay, and all eight Improved cuts produced the six requested panels.');

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1, hasTouch: true, reducedMotion: 'reduce' });
  monitor(mobile);
  await mobile.goto(base, { waitUntil: 'networkidle' });
  await verifyPlan(mobile, 600, 1);
  const controls = await mobile.locator('.settings').boundingBox();
  const preview = await mobile.locator('.studio-stage').boundingBox();
  assert.ok(controls.y > preview.y + preview.height);
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390);
  await capture(mobile, 'mobile');
  await mobile.locator('.sheet-key summary').click();
  await verifyTable(mobile.getByRole('table', { name: 'Panels on sheet 1' }), original);
  await mobile.getByRole('button', { name: 'Start cut replay' }).click();
  const mobileReplay = mobile.getByRole('region', { name: 'Cut replay' });
  const mobileNext = mobileReplay.getByRole('button', { name: 'Next cut', exact: true });
  const toolbarOffset = async () => (await mobileNext.boundingBox()).y - (await mobileReplay.boundingBox()).y;
  const firstToolbar = await toolbarOffset();
  await mobileNext.click();
  await mobileReplay.getByRole('heading', { name: 'After cut 1' }).waitFor();
  assert.ok(Math.abs(await toolbarOffset() - firstToolbar) < 1);
  await mobile.setViewportSize({ width: 320, height: 740 });
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 320);
  console.log('Chrome 390 and 320 px touch viewports: preview and controls stack, the sheet label key works, replay buttons stay in place, and the page has no horizontal overflow.');
  const animations = await mobileReplay.locator('.cut-drawing g rect').evaluateAll(nodes => nodes.flatMap(n => n.getAnimations()).length);
  assert.equal(animations, 0);
  await mobile.getByRole('button', { name: 'Exploded view' }).click();
  assert.equal(await mobile.locator('.model-tag[opacity="1"]').count(), original.length);
  console.log('Verified drag orbit, reset, explode/reassemble, model hit testing, linked part selection, rapid width edits and reduced motion.');
  assert.deepEqual(errors, []);

  const fallback = await browser.newPage();
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type === 'webgl2' ? null : original.call(this, type, ...args);
    };
  });
  await fallback.goto(base);
  await fallback.getByText('2D preview', { exact: true }).waitFor();
  await fallback.getByRole('spinbutton', { name: 'Width', exact: true }).fill('700');
  await verifyPlan(fallback, 700, 2);
  assert.ok(await fallback.getByRole('button', { name: 'Exploded view' }).isDisabled());
  console.log('WebGL-unavailable fallback kept dimension editing, the drawing, and both sheets available.');
} finally {
  await browser.close();
}
