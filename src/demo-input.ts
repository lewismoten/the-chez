// While Teddy's recording plays the levels, a live game key would move Teddy off the recorded route and
// leave the rest of the recording walking into walls. Escape still reaches the engine; the page's
// separate Tab handler preserves native focus navigation. Other live keys wait until the recording is done.
const SCROLL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'PageUp', 'PageDown', 'Home', 'End']);
const PAGE_CONTROL = 'button, input, select, textarea, summary, a[href]';

/** Holds live keys back from the engine while `replaying()`; returns a function that removes the hold. */
export function holdDemoInput(target: EventTarget, replaying: () => boolean) {
  const hold = (event: Event) => {
    const key = event as KeyboardEvent;
    if (!replaying() || key.key === 'Escape' || key.key === 'Tab' || key.metaKey) return;
    // Capture on window runs before the engine's own window listener, so it never sees this key.
    event.stopImmediatePropagation();
    // A focused page button keeps Enter and Space; elsewhere arrows and Space must not scroll the page.
    const control = (event.target as Element | null)?.closest?.(PAGE_CONTROL);
    if (!control && SCROLL_KEYS.has(key.key)) event.preventDefault();
  };
  target.addEventListener('keydown', hold, true);
  target.addEventListener('keyup', hold, true);
  return () => {
    target.removeEventListener('keydown', hold, true);
    target.removeEventListener('keyup', hold, true);
  };
}
