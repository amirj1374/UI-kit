# Common Components

Common utility components used across the application.

## AppStepper

A step-by-step wizard/stepper component for multi-step forms or processes.

### Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `steps` | `Step[]` | `[]` | Array of step definitions |
| `currentStep` | `number` | `0` | Current active step index |
| `vertical` | `boolean` | `false` | Display steps vertically |

### Usage

```vue
<script setup lang="ts">
import { AppStepper } from '@amirjalili1374/ui-kit'
import { ref } from 'vue'

const currentStep = ref(0)
const steps = [
  { title: 'Step 1', description: 'First step' },
  { title: 'Step 2', description: 'Second step' },
  { title: 'Step 3', description: 'Third step' }
]
</script>

<template>
  <AppStepper
    :steps="steps"
    :currentStep="currentStep"
    :vertical="false"
  />
</template>
```

## Loading

Full-screen loading overlay (`src/components/Loading.vue`). Mount it once; it is shown while the
Customizer store's `loading` flag is `true`.

Mount Loading inside the active theme scope. It inherits the Vuetify surface and on-surface colors. The message has an opaque background even when the animation is disabled. The backdrop uses 70% surface with 5px blur and falls back to 90% surface without blur. A host that teleports its own overlay outside v-app must carry the active theme to that overlay.

| Prop | Default | Notes |
|---|---|---|
| `label` | `ui.t('loading')` | Accessible name and visible text. |
| `animationLink` | `'/persian.json'` | URL of a Lottie JSON served by **the consumer**. Pass `''` for no animation. |

```vue
<script setup lang="ts">
import { Loading, useCustomizerStore } from '@amirjalili1374/ui-kit'

const customizer = useCustomizerStore()
customizer.SET_LOADING(true) // show; SET_LOADING(false) to hide
</script>

<template>
  <Loading animation-link="/animations/loader.json" />
</template>
```

Behavior:

- `role="status"`, `aria-live="polite"`, `aria-busy="true"`, labelled by `label`.
- The Lottie runtime (`vue3-lottie` → `lottie-web`) is **lazy-loaded** only when an animation is shown,
  so consumers that never show it do not ship it. If that chunk fails to load, the overlay still
  shows its label.
- With `prefers-reduced-motion: reduce` the animation does not autoplay or loop.
- Tests: `tests/components/Loading.spec.ts`.

### Importing the optional overlay

Import { Loading } from `@amirjalili1374/ui-kit/loading`. The legacy root export is unchanged. The lazy full player preserves animationLink compatibility, including expression support. For a strict script policy, use a host-provided light SVG loader with compatible local assets. Keep the optional full player out of that host's graph.
