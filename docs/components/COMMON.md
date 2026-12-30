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
| `loadPlayer` | lazy SVG light player | Optional async factory returning a Lottie-compatible player. |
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
- The overlay loads the SVG player and fetches JSON only while visible with a nonempty URL. Closing, changing the link or changing the factory aborts outstanding work and destroys the old instance. A failed request, invalid JSON or unavailable player leaves the status label visible.
- With `prefers-reduced-motion: reduce` the animation does not autoplay or loop.
- Tests: `tests/components/Loading.spec.ts`.

### Importing the optional overlay

Both `@amirjalili1374/ui-kit/loading` and the package root export the same component. The default player is now `lottie-web/build/player/lottie_light`. It renders SVG without an expression engine. The provided `persian.json` needs no expressions. Keep the factory reference stable across renders.

**Migration for custom animations**

The 1.15.0 default used the full player. Check existing assets for expressions and unsupported effects before adopting this change. The light player can silently omit them. For those assets, explicitly opt in to a compatible player. For example, a host with its own direct dependency on lottie-web can use the following for trusted JSON only.

```vue
<script setup lang="ts">
import { Loading } from '@amirjalili1374/ui-kit/loading'
const loadFullPlayer = async () => (await import('lottie-web')).default
</script>
<template>
  <Loading animation-link="/trusted/advanced.json" :load-player="loadFullPlayer" />
</template>
```

This opt-in can bring back the full player's eval warning and may conflict with a strict script policy. Prefer exporting an expression-free animation. The kit never switches to the full player automatically.
