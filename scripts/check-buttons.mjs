// Held inputs must target their original Machine and release on keyboard, pointer and focus loss.
import assert from 'node:assert/strict';
import { bindGameButton } from '../src/game-button.ts';
import { holdDemoInput } from '../src/demo-input.ts';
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
    send(button, 'pointerup');
    assert.equal(button.attributes.get('data-pressed'), 'false');
    assert.deepEqual(events.splice(0), [[scan, true], [scan, false]]);
    assert.deepEqual(replacementEvents, []);
    machine = first;
    for (const end of ['blur', 'pointercancel', 'lostpointercapture']) {
      send(button, 'pointerdown', { pointerId: 1 });
      send(button, end);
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
  const unhold = holdDemoInput(page, () => replaying);
  const engine = [];
  for (const type of ['keydown', 'keyup']) page.addEventListener(type, (event) => engine.push(`${type} ${event.key}`));
  const canvas = { closest: () => null }, control = { closest: () => ({}) };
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
  key('keydown', 'Escape');
  assert.deepEqual(engine.splice(0), ['keydown Escape'], 'Escape still reaches the engine during the demo');
  // Tab's real focus movement is checked below with the browser and the attached engine.
  const tour = { keyboard: { inject: (...args) => engine.push(args) } };
  const live = new Button();
  bindGameButton(live, 77, () => tour, () => replaying);
  send(live, 'pointerdown', { pointerId: 1 });
  send(live, 'pointerup');
  send(live, 'click', { detail: 0 });
  assert.deepEqual(engine.splice(0), [], 'page buttons are held back during the demo');
  replaying = false;
  key('keydown', 'ArrowRight');
  send(live, 'pointerdown', { pointerId: 1 });
  send(live, 'pointerup');
  assert.deepEqual(engine.splice(0), ['keydown ArrowRight', [77, true], [77, false]], 'live input returns once the recording is done');
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur', 'keyup', 'window blur']) {
    replaying = false;
    send(live, 'keydown', { key: ' ' });
    replaying = true;
    if (end === 'window blur') send(window, 'blur');
    else send(live, end, { key: ' ' });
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
  [session, `${session}\n        window.__rec = session.rec;`],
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
  assert.deepEqual(errors, []);
});
console.log('Play and Watch Teddy: Tab reaches all game buttons, Shift+Tab leaves the canvas, and Tab returns to it.');
