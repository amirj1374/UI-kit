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
        <LazyLottie
          v-if="animationLink"
          :animation-link="animationLink"
          :loop="!reducedMotion"
          :autoplay="!reducedMotion"
          class="lottie-animation"
        />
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
import { computed, defineAsyncComponent, defineComponent } from 'vue';
import { useUiKit } from '../platform/uiKit';

// vue3-lottie pulls in the full lottie-web runtime (~300 KB, uses `eval`).
// Load it only when an animation is actually shown, so consumers that never
// render this overlay do not ship or evaluate it. If the chunk fails to load,
// the overlay still shows its accessible label (the animation is decorative).
const LazyLottie = defineAsyncComponent({
  loader: () => import('vue3-lottie').then((module) => module.Vue3Lottie),
  errorComponent: defineComponent({ name: 'LoadingAnimationUnavailable', render: () => null }),
  onError: (_error, _retry, fail) => fail()
});

const reducedMotion =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

const props = withDefaults(
  defineProps<{
    label?: string;
    animationLink?: string;
  }>(),
  {
    label: undefined,
    animationLink: '/persian.json'
  }
);

const customizer = useCustomizerStore();
const ui = useUiKit();
const resolvedLabel = computed(() => props.label ?? ui.t('loading'));
</script>

<style scoped src="@/components/Loading.css"></style>
