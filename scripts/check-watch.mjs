// Watch Teddy with a viewer's hands on the controls: Hop held across playback start, a live Right arrow and
// an on-screen Right tap while the recording walks the yard must not strand it. One tick of Right once left
// Teddy at tile 29, 32 of the first level after all 244 recorded inputs had played. Its recording is read, its clock
// runs 10x so the whole tour fits in a minute or two); every input goes through the page.
// Development tools: Microsoft Playwright (Apache-2.0); see NOTICE.md.
import assert from 'node:assert/strict';
import { CHAPTERS } from '../src/chapters.ts';
import { withPage } from './page-check.mjs';

const machine = 'const current = new Machine(canvas, files);';
const fast = [machine, `${machine}\n  const started = performance.now();\n  current.now = () => started + (performance.now() - started) * 10;`];
const session = 'musicLink.session(session);';
// Release through the page at tick 2, even when several replay ticks run in one animation frame.
const watch = [session, `${session}
        window.__rec = session.rec;
        const advance = session.rec.doPlayback.bind(session.rec);
        session.rec.doPlayback = () => {
          const keys = advance();
          if (session.rec.tick === 2 && window.__hopReleaseTick === undefined) {
            document.querySelector('#hop').dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
            window.__hopReleaseTick = session.rec.tick;
          }
          return keys;
        };`];
const at = (page, tick) =>
  page.waitForFunction((n) => window.__rec?.playing && !window.__rec.halted && window.__rec.tick >= n, tick, { timeout: 60_000, polling: 'raf' });

await withPage({ port: 6113, patches: [fast, watch] }, async ({ page, errors, url }) => {
  await page.goto(url);
  await page.locator('#watch-demo').click();
  await page.waitForFunction(() => window.__rec && !window.__rec.playing);
  await page.locator('#hop').dispatchEvent('pointerdown', { pointerId: 1 });
  assert.equal(await page.locator('#hop').getAttribute('data-pressed'), 'true');
  assert.equal(await page.evaluate(() => window.__rec.playing), false, 'Hop is held before playback starts');
  await at(page, 12);
  assert.equal(await page.evaluate(() => window.__hopReleaseTick), 2, 'Hop was released at replay tick 2');
  assert.equal(await page.locator('#hop').getAttribute('data-pressed'), 'false');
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
console.log('Watch Teddy with Hop held across playback start and released at tick 2, live Right arrow and on-screen Right tap: the demo still reaches the finale');
