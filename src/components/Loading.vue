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
          <span v-if="customizer.loading">{{ resolvedLabel }}</span>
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

<style scoped>
/* Fade transition for the loading overlay */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.5s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.fade-enter-to,
.fade-leave-from {
  opacity: 1;
}

/* Fade and slide transition for the span */
.fade-slide-enter-active,
.fade-slide-leave-active {
  transition:
    opacity 0.5s ease,
    transform 0.5s ease;
}
.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(20px); /* Start slightly below */
}
.fade-slide-enter-to {
  opacity: 1;
  transform: translateY(0); /* End at its original position */
}
.fade-slide-leave-from {
  opacity: 1;
  transform: translateY(0);
}
.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(20px); /* Slide down on leave */
}

/* Fullscreen loading overlay */
.loading-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(255, 255, 255, 0.5); /* Light translucent white */
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: var(--ui-z-global-loading, 9999); /* Ensure it overlays other content */
  backdrop-filter: blur(8px); /* Apply blur effect to the overlay */
}

/* Center the animation */
.loading-wrapper {
  width: 200px;
  height: 200px;
  text-align: center;
}

/* Blur transition for background content */
.blur-background {
  filter: blur(10px);
  pointer-events: none; /* Disable interactions with blurred content */
  transition: filter 0.5s ease; /* Smooth blur transition */
}
</style>
