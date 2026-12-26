// Watch Teddy with a viewer's hands on the controls: a live Right arrow and an on-screen Right tap while the
// recording walks the yard must not strand it. One tick of Right once left Teddy at tile 29, 32 of the first
// level after all 244 recorded inputs had played. The engine is only watched (its recording is read, its clock
// runs 10x so the whole tour fits in a minute or two); every input goes through the page.
// Development tools: Microsoft Playwright (Apache-2.0); see NOTICE.md.
import assert from 'node:assert/strict';
import { CHAPTERS } from '../src/chapters.ts';
import { withPage } from './page-check.mjs';

const machine = 'const current = new Machine(canvas, files);';
const fast = [machine, `${machine}\n  const started = performance.now();\n  current.now = () => started + (performance.now() - started) * 10;`];
const session = 'musicLink.session(session);';
const watch = [session, `${session}\n        window.__rec = session.rec;`];
const at = (page, tick) =>
  page.waitForFunction((n) => window.__rec?.playing && !window.__rec.halted && window.__rec.tick >= n, tick, { timeout: 60_000, polling: 'raf' });

await withPage({ port: 4179, patches: [fast, watch] }, async ({ page, errors, url }) => {
  await page.goto(url);
  await page.locator('#watch-demo').click();
  await at(page, 12);
  await page.keyboard.down('ArrowRight');
  await at(page, 121);
  await page.keyboard.up('ArrowRight');
  await at(page, 200);
  await page.locator('#right').dispatchEvent('pointerdown', { pointerId: 1 });
  await at(page, 260);
  await page.locator('#right').dispatchEvent('pointerup', { pointerId: 1 });
  assert.equal(await page.locator('#status').textContent(), 'Teddy’s demo');
  // Stop at the finale, or once every recorded input has played and Teddy has stood still for 300 more ticks.
  await page.waitForFunction(
    () =>
      document.querySelector('#status')?.textContent === 'The experiment ends' ||
      (window.__rec.index >= window.__rec.keys.length && window.__rec.tick > window.__rec.lastKeyPress + 300),
    null,
    { timeout: 300_000 },
  );
  const where = await page.evaluate(() => `${document.querySelector('#chapter-name').textContent} at ${document.querySelector('#stripe-progress').textContent}, ${window.__rec.index} of ${window.__rec.keys.length} inputs played`);
  assert.equal(await page.locator('#status').textContent(), 'The experiment ends', `live input stranded the demo: ${where}`);
  assert.equal(await page.locator('#chapter-name').textContent(), 'Curtain call');
  assert.equal(await page.locator('#stripe-progress').textContent(), CHAPTERS.at(-1).readout);
  // Escape still reaches the engine once the levels are done; the closing screens still take a key.
  for (let attempt = 0; attempt < 30 && (await page.locator('#status').textContent()) !== 'Demo finished'; attempt++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
  }
  assert.equal(await page.locator('#status').textContent(), 'Demo finished');
  assert.deepEqual(errors, []);
});
console.log('Watch Teddy with live Right arrow and on-screen Right tap in the yard: the demo still reaches the finale');
