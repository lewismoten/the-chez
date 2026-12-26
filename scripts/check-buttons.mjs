// Held inputs must target their original Machine and release on keyboard, pointer and focus loss.
import assert from 'node:assert/strict';
import { bindGameButton } from '../src/game-button.ts';
import { holdDemoInput } from '../src/demo-input.ts';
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
  // Right tap stranded the demo in the first level), but Escape and Tab still do.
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
  key('keydown', 'Tab');
  assert.deepEqual(engine.splice(0), ['keydown Escape', 'keydown Tab'], 'only Escape and Tab reach the engine during the demo');
  const tour = { keyboard: { inject: (...args) => engine.push(args) } };
  const live = new Button();
  bindGameButton(live, 77, () => (replaying ? undefined : tour));
  send(live, 'pointerdown', { pointerId: 1 });
  send(live, 'pointerup');
  send(live, 'click', { detail: 0 });
  assert.deepEqual(engine.splice(0), [], 'page buttons are held back during the demo');
  replaying = false;
  key('keydown', 'ArrowRight');
  send(live, 'pointerdown', { pointerId: 1 });
  send(live, 'pointerup');
  assert.deepEqual(engine.splice(0), ['keydown ArrowRight', [77, true], [77, false]], 'live input returns once the recording is done');
  unhold();
  console.log('All five game buttons: Enter/Space, repeats, pointer focus, Machine replacement, cancellation, blur and assistive clicks passed; live input held back during the demo.');
} finally { delete globalThis.window; }
