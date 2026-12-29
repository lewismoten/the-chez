// Held inputs must target their original Machine and release on keyboard, pointer and focus loss.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindGameButton } from '../src/game-button.ts';
import { routeGameKeys } from '../src/demo-input.ts';
import { withPage } from './page-check.mjs';
class Button extends EventTarget {
  attributes = new Map();
  setAttribute(key, value) { this.attributes.set(key, value); }
  focus() { this.focused = true; }
  setPointerCapture() {}
}
const send = (target, type, props = {}) => {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, props);
  target.dispatchEvent(event);
  return event;
};
globalThis.window = new EventTarget();
try {
  for (const scan of [75, 77, 72, 80, 57]) {
    const events = [], replacementEvents = [];
    const first = { keyboard: { inject: (...args) => events.push(args) } };
    let machine = first;
    const button = new Button();
    bindGameButton(button, scan, () => machine);
    for (const key of ['Enter', ' ']) {
      assert.ok(send(button, 'keydown', { key }).defaultPrevented);
      assert.equal(button.attributes.get('data-pressed'), 'true');
      send(button, 'keydown', { key, repeat: true });
      send(button, 'keyup', { key });
      assert.equal(button.attributes.get('data-pressed'), 'false');
      assert.deepEqual(events.splice(0), [[scan, true], [scan, false]]);
    }
    send(button, 'pointerdown', { pointerId: 1 });
    assert.equal(button.attributes.get('data-pressed'), 'true');
    assert.ok(button.focused);
    machine = { keyboard: { inject: (...args) => replacementEvents.push(args) } };
    send(button, 'pointerup', { pointerId: 1 });
    assert.equal(button.attributes.get('data-pressed'), 'false');
    assert.deepEqual(events.splice(0), [[scan, true], [scan, false]]);
    assert.deepEqual(replacementEvents, []);
    machine = first;
    for (const end of ['pointercancel', 'lostpointercapture']) {
      send(button, 'pointerdown', { pointerId: 1 });
      send(button, end, { pointerId: 1 });
      assert.equal(button.attributes.get('data-pressed'), 'false');
      assert.deepEqual(events.splice(0), [[scan, true], [scan, false]]);
    }
    send(button, 'click', { detail: 0 });
    assert.deepEqual(events.splice(0), [[scan, true], [scan, false]]);
    send(button, 'keydown', { key: ' ' });
    send(window, 'blur');
    assert.equal(button.attributes.get('data-pressed'), 'false');
    assert.deepEqual(events.splice(0), [[scan, true], [scan, false]]);
  }
  // Watch Teddy: while the recording plays the levels, live keys must not reach the engine (a single
  // Right tap stranded the demo in the first level). Escape still reaches the engine.
  const page = new EventTarget();
  let replaying = true;
  const unhold = routeGameKeys(page, () => true, () => replaying);
  const engine = [];
  for (const type of ['keydown', 'keyup']) page.addEventListener(type, (event) => engine.push(`${type} ${event.key}`));
  const canvas = { closest: () => null }, control = { closest() { return this; } };
  const key = (type, key, target = canvas) => {
    const event = new Event(type, { cancelable: true });
    Object.defineProperty(event, 'target', { value: target });
    Object.assign(event, { key });
    page.dispatchEvent(event);
    return event;
  };
  assert.ok(key('keydown', 'ArrowRight').defaultPrevented, 'a held-back arrow must not scroll the page');
  key('keyup', 'ArrowRight');
  assert.equal(key('keydown', ' ', control).defaultPrevented, false, 'Space still activates a focused page button');
  key('keyup', ' ', control);
  key('keydown', 'Escape');
  assert.deepEqual(engine.splice(0), ['keydown Escape'], 'Escape still reaches the engine during the demo');
  // Tab's real focus movement is checked below with the browser and the attached engine.
  const tour = { keyboard: { inject: (...args) => engine.push(args) } };
  const live = new Button();
  bindGameButton(live, 77, () => tour, () => replaying);
  send(live, 'pointerdown', { pointerId: 1 });
  send(live, 'pointerup', { pointerId: 1 });
  send(live, 'click', { detail: 0 });
  assert.deepEqual(engine.splice(0), [], 'page buttons are held back during the demo');
  replaying = false;
  key('keydown', 'ArrowRight');
  send(live, 'pointerdown', { pointerId: 1 });
  send(live, 'pointerup', { pointerId: 1 });
  assert.deepEqual(engine.splice(0), ['keydown ArrowRight', [77, true], [77, false]], 'live input returns once the recording is done');
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'keyup', 'window blur']) {
    replaying = false;
    const pointer = ['pointerup', 'pointercancel', 'lostpointercapture'].includes(end);
    if (pointer) send(live, 'pointerdown', { pointerId: 1 });
    else send(live, 'keydown', { key: ' ' });
    replaying = true;
    if (end === 'window blur') send(window, 'blur');
    else send(live, end, { key: ' ', pointerId: 1 });
    assert.equal(live.attributes.get('data-pressed'), 'false', `${end} clears the held button`);
    assert.deepEqual(engine.splice(0), [[77, true]], `${end} must not inject a release into the replay`);
    replaying = false;
    send(live, 'click', { detail: 0 });
    assert.deepEqual(engine.splice(0), [[77, true], [77, false]], `${end} leaves the button ready after playback`);
  }
  unhold();
  console.log('All five game buttons: Enter/Space, repeats, pointer focus, Machine replacement, cancellation, blur and assistive clicks passed; presses and held-button releases stay out of the replay.');
} finally { delete globalThis.window; }

const machine = 'const current = new Machine(canvas, files);';
const session = 'musicLink.session(session);';
await withPage({ port: 6114, patches: [
  [machine, `${machine}\n  const started = performance.now();\n  current.now = () => started + (performance.now() - started) * 10;`],
  [session, `${session}\n        window.__rec = session.rec; window.__keyboard = current.keyboard; window.__sessions = (window.__sessions ?? 0) + 1;`],
] }, async ({ page, errors, url }) => {
  for (const mode of ['Play', 'Watch Teddy']) {
    await page.goto(url);
    await page.locator(mode === 'Play' ? '#start' : '#watch-demo').click();
    await page.waitForFunction((mode) => mode === 'Play'
      ? document.querySelector('#status').textContent === 'Playing · 3 tries'
      : window.__rec?.playing && !window.__rec.halted && window.__rec.tick >= 12, mode);
    const canvas = page.locator('#engine-canvas');
    await canvas.focus();
    await page.keyboard.press('Tab');
    assert.equal(await canvas.evaluate(el => el === document.activeElement), false, `${mode}: Tab moves focus off the canvas`);
    assert.equal(await page.locator('#left').evaluate(el => el === document.activeElement), true, `${mode}: Tab reaches the page controls`);
    for (const id of ['right', 'hop', 'down', 'bark', 'restart', 'music-toggle']) {
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(`#${id}`).evaluate(el => el === document.activeElement), true, `${mode}: Tab reaches ${id}`);
    }
    await canvas.focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await canvas.evaluate(el => el === document.activeElement), false, `${mode}: Shift+Tab moves focus off the canvas`);
    assert.equal(await page.evaluate(() => document.activeElement.matches('a[href], button, input, summary')), true, `${mode}: Shift+Tab reaches a page control`);
    await page.keyboard.press('Tab');
    assert.equal(await canvas.evaluate(el => el === document.activeElement), true, `${mode}: Tab returns to the canvas`);
  }
  const waitForPlay = () => page.waitForFunction(() => document.querySelector('#status').textContent === 'Playing · 3 tries');
  async function play() {
    await page.goto(url);
    await page.locator('#start').click();
    await waitForPlay();
  }
  const held = () => page.evaluate(() => [...window.__keyboard.down]);
  const right = page.locator('#right');
  for (const key of ['Enter', 'Space']) {
    await test(`Tab and ${key} toggle Music in Play`, async () => {
      await play();
      for (let i = 0; i < 7; i++) await page.keyboard.press('Tab');
      const music = page.locator('#music-toggle');
      const before = await music.getAttribute('aria-pressed');
      await page.keyboard.press(key);
      assert.equal(await music.getAttribute('aria-pressed'), String(before !== 'true'));
    });
    await test(`Tab and ${key} restart Play`, async () => {
      await play();
      for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'restart');
      const restart = page.locator('#restart');
      await restart.evaluate(el => el.addEventListener('click', () => { window.__restarted = true; }, { once: true }));
      await page.keyboard.press(key);
      assert.equal(await page.evaluate(() => !!window.__restarted), true, 'Restart received a native click');
      await page.waitForFunction(() => window.__sessions === 2);
      await waitForPlay();
    });
  }
  await test('Space released over Left reaches the engine and the next Bark registers', async () => {
    await play();
    await page.keyboard.down('Space');
    assert.deepEqual(await held(), [57]);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'left');
    await page.keyboard.up('Space');
    const afterTab = await held();
    for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
    await page.locator('#bark').evaluate(el => {
      let before;
      el.addEventListener('keydown', () => { before = window.__keyboard.events.length; }, { capture: true, once: true });
      el.addEventListener('keydown', () => { window.__barkPress = window.__keyboard.events.slice(before); }, { once: true });
    });
    await page.keyboard.press('Enter');
    assert.deepEqual({ afterTab, barkPress: await page.evaluate(() => window.__barkPress) }, { afterTab: [], barkPress: [57] });
    assert.deepEqual(await held(), []);
  });
  for (const second of ['bark', 'right']) {
    await test(`Hold Right while a second finger presses ${second}`, async () => {
      await play();
      await right.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const point = async (selector, id) => {
        const box = await page.locator(selector).boundingBox();
        return { id, x: box.x + box.width / 2 + id, y: box.y + box.height / 2 };
      };
      const a = await point('#right', 1), b = await point(`#${second}`, 2);
      const touch = await page.context().newCDPSession(page);
      const sendTouch = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
      try {
        await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
        await sendTouch('touchStart', [a]);
        await sendTouch('touchStart', [a, b]);
        assert.deepEqual(await held(), second === 'right' ? [77] : [77, 57]);
        await sendTouch('touchEnd', [b]);
        assert.deepEqual(await held(), [77]);
        assert.equal(await right.getAttribute('data-pressed'), 'true');
        await sendTouch('touchEnd', []);
        assert.deepEqual(await held(), []);
        assert.equal(await right.getAttribute('data-pressed'), 'false');
      } finally {
        await touch.send('Emulation.setTouchEmulationEnabled', { enabled: false });
        await touch.detach();
      }
    });
  }
  await test('Right stays held until its last activation key comes up', async () => {
    await play();
    await right.focus();
    await page.keyboard.down('Space');
    await page.keyboard.press('Enter');
    assert.deepEqual(await held(), [77]);
    assert.equal(await right.getAttribute('data-pressed'), 'true');
    await page.keyboard.up('Space');
    assert.deepEqual(await held(), []);
    assert.equal(await right.getAttribute('data-pressed'), 'false');
  });
  assert.deepEqual(errors, []);
});
console.log('Play and Watch Teddy: Tab reaches all game buttons, Shift+Tab leaves the canvas, and Tab returns to it.');
