import { onBeforeUnmount, onMounted, type Ref } from 'vue';
import { isNavSearchShortcut, NAV_SHORTCUT_LISTENER_OPTIONS } from './shortcut';

/** Opens the command palette with Ctrl+K (Windows/Linux) or Cmd+K (macOS), on any keyboard layout. */
export function useCommandPaletteShortcut(open: Ref<boolean>, target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window) {
  const onKeydown = (event: Event) => {
    if (!isNavSearchShortcut(event as KeyboardEvent)) return;
    event.preventDefault();
    open.value = !open.value;
  };
  onMounted(() => target.addEventListener('keydown', onKeydown, NAV_SHORTCUT_LISTENER_OPTIONS));
  onBeforeUnmount(() => target.removeEventListener('keydown', onKeydown, NAV_SHORTCUT_LISTENER_OPTIONS));
}
