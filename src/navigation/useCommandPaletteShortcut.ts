import { onBeforeUnmount, onMounted, type Ref } from 'vue';

/** Opens the command palette with Ctrl+K (Windows/Linux) or Cmd+K (macOS). */
export function useCommandPaletteShortcut(open: Ref<boolean>, target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window) {
  const onKeydown = (event: Event) => {
    const keyboard = event as KeyboardEvent;
    if ((keyboard.ctrlKey || keyboard.metaKey) && !keyboard.altKey && keyboard.key.toLowerCase() === 'k') {
      keyboard.preventDefault();
      open.value = !open.value;
    }
  };
  onMounted(() => target.addEventListener('keydown', onKeydown));
  onBeforeUnmount(() => target.removeEventListener('keydown', onKeydown));
}
