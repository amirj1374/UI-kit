import { onBeforeUnmount } from 'vue';

// Each instance owns one read. Invalidate before aborting: even non-cooperative loaders can't publish.
export function useLatestRequest() {
  let active: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  function invalidate() {
    clearTimeout(timer);
    timer = undefined;
    const old = active;
    active = undefined;
    old?.abort();
  }
  function start() {
    invalidate();
    if (disposed) return;
    const controller = new AbortController();
    active = controller;
    return {
      signal: controller.signal,
      current: () => active === controller,
      finish: () => {
        if (active === controller) active = undefined;
      }
    };
  }
  function schedule(run: () => void, delay: number) {
    invalidate();
    if (!disposed)
      timer = setTimeout(() => {
        timer = undefined;
        run();
      }, delay);
  }
  onBeforeUnmount(() => {
    disposed = true;
    invalidate();
  });
  return { start, schedule, invalidate };
}
