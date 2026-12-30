<template>
  <transition name="fade">
    <div
      class="loading-overlay"
      v-if="customizer.loading"
      role="status"
      aria-live="polite"
      aria-busy="true"
      :aria-label="resolvedLabel"
      :dir="ui.direction.value"
    >
      <div class="loading-wrapper">
        <div v-if="animationLink" ref="container" class="lottie-animation-container lottie-animation" aria-hidden="true" />
        <!-- Add a separate transition for the span -->
        <transition name="fade-slide">
          <span v-if="customizer.loading" class="loading-label">{{ resolvedLabel }}</span>
        </transition>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { useCustomizerStore } from '@/stores/customizer';
import { computed, ref, watch } from 'vue';
import { useUiKit } from '../platform/uiKit';

import type { LottiePlayer } from 'lottie-web';

defineOptions({ name: 'UiLoading' });

async function lightPlayer() {
  return (await import('lottie-web/build/player/lottie_light')).default;
}

const reducedMotion =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

const props = withDefaults(
  defineProps<{
    label?: string;
    animationLink?: string;
    loadPlayer?: () => Promise<Pick<LottiePlayer, 'loadAnimation'>>;
  }>(),
  {
    label: undefined,
    animationLink: '/persian.json'
  }
);

const customizer = useCustomizerStore();
const ui = useUiKit();
const resolvedLabel = computed(() => props.label ?? ui.t('loading'));

const container = ref<HTMLDivElement>();
watch(
  [container, () => props.animationLink, () => props.loadPlayer],
  async ([element, url, loadPlayer], _, onCleanup) => {
    if (!element || !url) return;
    const controller = new AbortController();
    const { signal } = controller;
    let animation: ReturnType<LottiePlayer['loadAnimation']> | undefined;
    onCleanup(() => {
      controller.abort();
      animation?.destroy();
    });

    try {
      const [player, response] = await Promise.all([(loadPlayer ?? lightPlayer)(), fetch(url, { signal })]);
      if (!response.ok || signal.aborted) return;
      const animationData: unknown = await response.json();
      if (
        signal.aborted ||
        !animationData ||
        typeof animationData !== 'object' ||
        !('layers' in animationData) ||
        !Array.isArray(animationData.layers)
      )
        return;
      animation = player.loadAnimation({
        container: element,
        renderer: 'svg',
        animationData,
        loop: !reducedMotion,
        autoplay: !reducedMotion
      });
    } catch {
      // The animation is decorative. Keep the accessible status even if loading fails.
      controller.abort();
    }
  },
  { flush: 'post' }
);
</script>

<style scoped src="@/components/Loading.css"></style>
