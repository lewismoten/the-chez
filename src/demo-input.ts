// Register before the engine attaches its window listeners. Bubbling lets the game buttons
// update their own pressed state first, including a title key released during playback.
const SCROLL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'PageUp', 'PageDown', 'Home', 'End']);
const PAGE_CONTROL = 'button, input, select, textarea, summary, a[href]';

export function routeGameKeys(target: Window, attached: () => boolean, replaying: () => boolean) {
  const owners = new Map<string, Element | null>();
  const route = (event: KeyboardEvent) => {
    const control = (event.target as Element | null)?.closest?.(PAGE_CONTROL);
    if (event.key === 'Enter' || event.key === ' ') {
      const id = event.code || event.key;
      if (event.type === 'keydown' && !event.repeat) owners.set(id, control ?? null);
      const owner = owners.get(id);
      if (event.type === 'keyup') owners.delete(id);
      if (owner && attached()) {
        // The browser activates the original focused control. A focus change cancels activation.
        if (owner !== control) event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
    }
    if (attached() && event.key === 'Tab') {
      event.stopImmediatePropagation();
      return;
    }
    if (!replaying() || event.key === 'Escape' || event.key === 'Tab' || event.metaKey) return;
    event.stopImmediatePropagation();
    if (!control && SCROLL_KEYS.has(event.key)) event.preventDefault();
  };
  const forget = () => owners.clear();
  target.addEventListener('keydown', route);
  target.addEventListener('keyup', route);
  target.addEventListener('blur', forget);
  return () => {
    target.removeEventListener('keydown', route);
    target.removeEventListener('keyup', route);
    target.removeEventListener('blur', forget);
  };
}
