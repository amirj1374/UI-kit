/**
 * Ctrl+K (Windows/Linux) or Cmd+K (macOS) for the navigation search.
 * Matches the physical key (`code === 'KeyK'`), so it also works with non-Latin layouts: with the
 * Persian layout `event.key` is «ن», and a key-only check lets the browser's own Ctrl+K run instead.
 * Shift/Alt combinations and IME composition are left to the browser and other handlers.
 */
export function isNavSearchShortcut(event: KeyboardEvent): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.isComposing) return false;
  return event.code === 'KeyK' || event.key?.toLowerCase() === 'k';
}

/** Capture phase: runs before page handlers can stop propagation, so `preventDefault` always wins the race. */
export const NAV_SHORTCUT_LISTENER_OPTIONS: AddEventListenerOptions = { capture: true };
