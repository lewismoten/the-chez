// Keep native button focus while sending held inputs through the engine keyboard.
import type { Machine } from '@lewismoten/gamemaker-sandbox-engine';
type GameInput = Pick<Machine, 'keyboard'>;

export function bindGameButton(
  button: HTMLButtonElement,
  scan: number,
  getMachine: () => GameInput | undefined,
  replaying: () => boolean = () => false,
) {
  const pointers = new Set<number>();
  const keys = new Set<string>();
  let held: GameInput | undefined;
  let pressed = false;
  const update = () => {
    const active = pointers.size > 0 || keys.size > 0;
    if (active === pressed) return;
    pressed = active;
    button.setAttribute('data-pressed', String(active));
    if (active) {
      held = replaying() ? undefined : getMachine();
      held?.keyboard.inject(scan, true);
    } else {
      if (!replaying()) held?.keyboard.inject(scan, false);
      held = undefined;
    }
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.focus({ preventScroll: true });
    button.setPointerCapture(event.pointerId);
    pointers.add(event.pointerId);
    update();
  });
  const releasePointer = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    update();
  };
  button.addEventListener('pointerup', releasePointer);
  button.addEventListener('pointercancel', releasePointer);
  button.addEventListener('lostpointercapture', releasePointer);
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) keys.add(event.code || event.key);
    update();
  });
  button.addEventListener('keyup', (event) => {
    if (!keys.delete(event.code || event.key)) return;
    event.preventDefault();
    update();
  });
  button.addEventListener('blur', () => {
    keys.clear();
    update();
  });
  // Assistive technology can activate a button with a click alone.
  button.addEventListener('click', (event) => {
    if (event.detail !== 0 || pressed || replaying()) return;
    const machine = getMachine();
    machine?.keyboard.inject(scan, true);
    machine?.keyboard.inject(scan, false);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    pointers.clear();
    update();
  });
}
