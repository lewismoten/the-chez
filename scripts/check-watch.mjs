// Development tools: Microsoft Playwright (Apache-2.0); see NOTICE.md.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAPTERS } from '../src/chapters.ts';
import { withPage } from './page-check.mjs';

const machine = 'const current = new Machine(canvas, files);';
const fast = [machine, `${machine}\n  const started = performance.now();\n  current.now = () => started + (performance.now() - started) * 10;`];
const session = 'musicLink.session(session);';
// Release through the page at tick 2, even when several replay ticks run in one animation frame.
const watch = [session, `${session}
        window.__rec = session.rec;
        window.__keyboard = current.keyboard;
        const advance = session.rec.doPlayback.bind(session.rec);
        session.rec.doPlayback = () => {
          const keys = advance();
          if (window.__blurFrame && session.rec.tick === 2 && !window.__blurResult) {
            document.querySelector('#hop').dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
            const pressed = document.querySelector('#hop').dataset.pressed;
            const down = [...current.keyboard.down];
            window.__blurFrame.contentWindow.focus();
            window.__blurResult = { tick: session.rec.tick, pressed, down, queue: [...current.keyboard.events] };
          }
          return keys;
        };`];
const at = (page, tick) =>
  page.waitForFunction((n) => window.__rec?.playing && !window.__rec.halted && window.__rec.tick >= n, tick, { timeout: 60_000, polling: 'raf' });

await withPage({ port: 6113, patches: [fast, watch] }, async ({ page, errors, url }) => {
  async function title() {
    await page.goto(url);
    await page.locator('#watch-demo').click();
    await page.waitForFunction(() => window.__rec && !window.__rec.playing);
  }
  for (const key of ['Enter', 'Space']) {
    await test(`Hop releases locally when title ${key} comes up during playback`, async () => {
      await title();
      await page.locator('#hop').focus();
      await page.keyboard.down(key);
      assert.equal(await page.locator('#hop').getAttribute('data-pressed'), 'true');
      assert.equal(await page.evaluate(() => window.__rec.playing), false);
      await at(page, 12);
      // A listener installed after the engine would see an unguarded raw keyup too.
      await page.evaluate(() => window.addEventListener('keyup', () => { window.__leaked = true; }));
      await page.keyboard.up(key);
      assert.equal(await page.locator('#hop').getAttribute('data-pressed'), 'false');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'hop');
      assert.equal(await page.evaluate(() => !!window.__leaked || window.__keyboard.down.has(72)), false);
    });
  }
  await test('Escape in the first chapter reports an interrupted demo', async () => {
    await title();
    await at(page, 12);
    await page.keyboard.press('Escape');
    await page.locator('#game-overlay').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#chapter-name').textContent(), CHAPTERS[0].name);
    assert.equal(await page.locator('#status').textContent(), 'Demo interrupted');
    assert.equal(await page.locator('#overlay-title').textContent(), 'Demo interrupted');
    assert.match(await page.locator('#overlay-text').textContent(), /stopped before the finale/);
  });
  await test('Window blur after Hop releases at tick 2 leaves the tour on route', async () => {
    await title();
    await page.evaluate(() => {
      window.__blurFrame = document.body.appendChild(document.createElement('iframe'));
      window.addEventListener('blur', (event) => { window.__trustedBlur = event.isTrusted; }, { once: true });
    });
    await page.locator('#hop').dispatchEvent('pointerdown', { pointerId: 1 });
    assert.equal(await page.locator('#hop').getAttribute('data-pressed'), 'true');
    assert.deepEqual(await page.evaluate(() => [window.__rec.playing, window.__keyboard.down.has(72)]), [false, true]);
    await at(page, 12);
    assert.equal(await page.evaluate(() => window.__trustedBlur), true);
    const blur = await page.evaluate(() => window.__blurResult);
    assert.equal(blur.tick, 2);
    assert.equal(blur.pressed, 'false');
    await page.locator('#engine-canvas').focus();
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
    assert.deepEqual(blur, { tick: 2, pressed: 'false', down: [], queue: [] }, `after blur: ${where}`);
    assert.equal(await page.locator('#status').textContent(), 'The experiment ends', `live input stranded the demo: ${where}`);
    assert.equal(await page.locator('#chapter-name').textContent(), 'Curtain call');
    assert.equal(await page.locator('#stripe-progress').textContent(), CHAPTERS.at(-1).readout);
    // The closing screens still take Enter.
    for (let attempt = 0; attempt < 30 && (await page.locator('#status').textContent()) !== 'Demo finished'; attempt++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
    }
    assert.equal(await page.locator('#status').textContent(), 'Demo finished');
    assert.match(await page.locator('#overlay-text').textContent(), /Teddy showed the way/);
  });
  assert.deepEqual(errors, []);
});
