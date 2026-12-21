<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref } from 'vue';
import { useUiKit } from '../../platform/uiKit';
import { appFormKey, sectionDomId, type SectionValidation } from './formContext';

/**
 * One section of an `AppForm`. Wraps its own VForm so it can be validated alone; the fields inside
 * are ordinary consumer templates with their own `rules`. The section stays mounted in every
 * presentation mode (hidden with v-show), so values and validation state survive mode switches.
 * (Not to be confused with `AppFormSection`, a presentation-only layout block.)
 */
const props = defineProps<{
  id: string;
  title: string;
}>();

const ui = useUiKit();
const context = inject(appFormKey, null);
const form = ref<{ validate: () => Promise<SectionValidation>; resetValidation: () => void } | null>(null);

const formId = context?.formId ?? 'app-form';
const mode = computed(() => context?.mode.value ?? 'continuous');
const visible = computed(() => !context || context.isActive(props.id));
const expanded = computed(() => !context || context.isExpanded(props.id));
const errorCount = computed(() => context?.errorCount(props.id) ?? 0);
const ids = computed(() => ({
  panel: sectionDomId(formId, props.id, 'panel'),
  tab: sectionDomId(formId, props.id, 'tab'),
  heading: sectionDomId(formId, props.id, 'heading'),
  body: sectionDomId(formId, props.id, 'body')
}));

async function validate(): Promise<SectionValidation> {
  const result = await form.value?.validate();
  return { valid: result?.valid ?? true, errors: result?.errors ?? [] };
}

context?.register({
  id: props.id,
  title: props.title,
  validate,
  resetValidation: () => form.value?.resetValidation()
});
onBeforeUnmount(() => context?.unregister(props.id));

defineExpose({ validate });
</script>

<template>
  <section
    v-show="visible"
    :id="ids.panel"
    class="app-adaptive-section"
    :class="[`app-adaptive-section--${mode}`, { 'app-adaptive-section--invalid': errorCount > 0 }]"
    :data-section-id="id"
    :role="mode === 'tabs' ? 'tabpanel' : undefined"
    :aria-labelledby="mode === 'tabs' ? ids.tab : ids.heading"
    tabindex="-1"
  >
    <h3 v-if="mode === 'accordion'" class="app-adaptive-section__heading">
      <button
        :id="ids.heading"
        type="button"
        class="app-adaptive-section__toggle"
        :aria-expanded="expanded"
        :aria-controls="ids.body"
        @click="context?.toggle(id)"
      >
        <span>{{ title }}</span>
        <span v-if="errorCount" class="app-adaptive-section__badge" :aria-label="ui.t('sectionErrorCount', { count: errorCount })">
          {{ errorCount }}
        </span>
        <span class="app-adaptive-section__chevron" :class="{ 'app-adaptive-section__chevron--open': expanded }" aria-hidden="true" />
      </button>
    </h3>
    <h3 v-else-if="mode !== 'tabs'" :id="ids.heading" class="app-adaptive-section__title">{{ title }}</h3>

    <div v-show="expanded" :id="ids.body" class="app-adaptive-section__body">
      <v-form ref="form" @submit.prevent="context?.submit()">
        <slot />
      </v-form>
    </div>
  </section>
</template>

<style scoped>
.app-adaptive-section {
  outline: none;
}
.app-adaptive-section--accordion {
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  border-radius: 8px;
}
.app-adaptive-section--accordion .app-adaptive-section__body {
  padding: 0 16px 16px;
}
.app-adaptive-section__heading,
.app-adaptive-section__title {
  margin: 0 0 12px;
  font-size: 1rem;
  font-weight: 600;
}
.app-adaptive-section--accordion .app-adaptive-section__heading {
  margin: 0;
}
.app-adaptive-section__toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 14px 16px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.app-adaptive-section__toggle:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}
.app-adaptive-section__badge {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgb(var(--v-theme-error));
  color: rgb(var(--v-theme-on-error));
  font-size: 0.75em;
  line-height: 20px;
  text-align: center;
}
.app-adaptive-section__chevron {
  width: 8px;
  height: 8px;
  margin-inline-start: auto;
  /* Physical borders on purpose: the chevron points down (closed) / up (open) in LTR and RTL alike. */
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: translateY(-2px) rotate(45deg);
}
.app-adaptive-section__chevron--open {
  transform: translateY(2px) rotate(-135deg);
}
@media (prefers-reduced-motion: no-preference) {
  .app-adaptive-section__chevron {
    transition: transform 0.15s ease;
  }
}
</style>
