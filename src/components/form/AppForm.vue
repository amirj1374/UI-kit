<script setup lang="ts">
import { computed, nextTick, provide, reactive, ref, shallowRef, useId, watch } from 'vue';
import { getActivePinia } from 'pinia';
import { useUiKit } from '../../platform/uiKit';
import { useCustomizerStore } from '../../stores/customizer';
import type { FormPresentation } from '../../utils/customizerPreferences';
import { appFormKey, sectionDomId, type AppFormContext, type FormSectionRegistration, type SectionValidation } from './formContext';

/**
 * Coordinates a multi-section form: whole-form and per-section validation, error navigation and
 * focus, section navigation and submission. It never owns field values or rules — fields are
 * explicit templates in the consumer with their own Vuetify `rules`.
 *
 * Presentation comes from the Customizer (`formPresentation`) unless `presentation` overrides it.
 * Every section stays mounted in every mode, so switching layout keeps values and validation state.
 */
const props = withDefaults(
  defineProps<{
    /** Per-form override of the Customizer preference. */
    presentation?: FormPresentation;
    /** Business guard for leaving a section (stepper "next"/forward jumps) and for submission. */
    beforeLeave?: (sectionId: string) => boolean | Promise<boolean>;
    submitLabel?: string;
    loading?: boolean;
  }>(),
  { presentation: undefined, beforeLeave: undefined, submitLabel: undefined, loading: false }
);

const emit = defineEmits<{
  submit: [];
  'section-change': [sectionId: string];
}>();

const ui = useUiKit();
const formId = `app-form-${useId()}`;
const customizer = getActivePinia() ? useCustomizerStore() : null;

const sections = shallowRef<FormSectionRegistration[]>([]);
const activeId = ref<string | null>(null);
const expanded = reactive(new Set<string>());
const errors = reactive<Record<string, number>>({});
const submitting = ref(false);

const requested = computed<FormPresentation>(() => props.presentation ?? customizer?.formPresentation ?? 'continuous');
// A single section has nothing to navigate between: always render it continuously.
const mode = computed<FormPresentation>(() => (sections.value.length <= 1 ? 'continuous' : requested.value));
const activeIndex = computed(() => sections.value.findIndex((section) => section.id === activeId.value));
const isFirstStep = computed(() => activeIndex.value <= 0);
const isLastStep = computed(() => activeIndex.value === sections.value.length - 1);
const canSubmitHere = computed(() => mode.value !== 'stepper' || isLastStep.value);

function register(section: FormSectionRegistration) {
  sections.value = [...sections.value.filter((existing) => existing.id !== section.id), section];
  if (!activeId.value) activeId.value = section.id;
  if (expanded.size === 0) expanded.add(section.id);
}

function unregister(id: string) {
  sections.value = sections.value.filter((section) => section.id !== id);
  expanded.delete(id);
  delete errors[id];
  if (activeId.value === id) activeId.value = sections.value[0]?.id ?? null;
}

// Switching to accordion keeps the section the user was on open.
watch(mode, (next) => {
  if (next === 'accordion' && activeId.value) expanded.add(activeId.value);
});
watch(activeId, (id) => id && emit('section-change', id));

const errorCount = (id: string) => errors[id] ?? 0;
const isActive = (id: string) => (mode.value === 'tabs' || mode.value === 'stepper' ? activeId.value === id : true);
const isExpanded = (id: string) => (mode.value === 'accordion' ? expanded.has(id) : true);
const toggle = (id: string) => {
  activeId.value = id;
  if (expanded.has(id)) expanded.delete(id);
  else expanded.add(id);
};

async function validateSection(section: FormSectionRegistration): Promise<SectionValidation> {
  const result = await section.validate();
  errors[section.id] = result.errors.reduce((count, error) => count + Math.max(1, error.errorMessages.length), 0);
  return result;
}

/** Shows a section in the current mode and moves focus to a field (or the section). */
async function reveal(sectionId: string, fieldId?: string | number) {
  activeId.value = sectionId;
  if (mode.value === 'accordion') expanded.add(sectionId);
  await nextTick();
  const target =
    (fieldId !== undefined && document.getElementById(String(fieldId))) ||
    document.getElementById(sectionDomId(formId, sectionId, 'panel'));
  if (!target) return;
  target.scrollIntoView?.({ block: 'center', behavior: 'auto' });
  if (target instanceof HTMLElement) target.focus({ preventScroll: true });
}

/** Validates every section in order; reveals and focuses the first invalid field. */
async function validate(): Promise<boolean> {
  let firstInvalid: { section: FormSectionRegistration; result: SectionValidation } | null = null;
  for (const section of sections.value) {
    const result = await validateSection(section);
    if (!result.valid && !firstInvalid) firstInvalid = { section, result };
  }
  if (firstInvalid) await reveal(firstInvalid.section.id, firstInvalid.result.errors[0]?.id);
  return !firstInvalid;
}

async function canLeave(sectionId: string): Promise<boolean> {
  const section = sections.value.find((candidate) => candidate.id === sectionId);
  if (!section) return true;
  const result = await validateSection(section);
  if (!result.valid) {
    await reveal(sectionId, result.errors[0]?.id);
    return false;
  }
  if (props.beforeLeave && !(await props.beforeLeave(sectionId))) {
    await reveal(sectionId);
    return false;
  }
  return true;
}

/** Navigates to a section. In stepper mode forward jumps pass every intermediate guard. */
async function goTo(sectionId: string): Promise<boolean> {
  const target = sections.value.findIndex((section) => section.id === sectionId);
  if (target < 0) return false;
  if (mode.value === 'stepper' && target > activeIndex.value) {
    for (let index = Math.max(0, activeIndex.value); index < target; index++) {
      if (!(await canLeave(sections.value[index].id))) return false;
    }
  }
  await reveal(sectionId);
  return true;
}

async function next() {
  const following = sections.value[activeIndex.value + 1];
  return following ? goTo(following.id) : false;
}

function previous() {
  const preceding = sections.value[activeIndex.value - 1];
  if (preceding) void reveal(preceding.id);
}

/** Validates everything and runs every section guard in every mode, then emits `submit`. */
async function submit(): Promise<boolean> {
  if (submitting.value) return false;
  submitting.value = true;
  try {
    if (!(await validate())) return false;
    if (props.beforeLeave) {
      for (const section of sections.value) {
        if (!(await props.beforeLeave(section.id))) {
          await reveal(section.id);
          return false;
        }
      }
    }
    emit('submit');
    return true;
  } finally {
    submitting.value = false;
  }
}

function resetValidation() {
  for (const section of sections.value) section.resetValidation();
  for (const id of Object.keys(errors)) delete errors[id];
}

function onTabKeydown(event: KeyboardEvent) {
  const keys = ui.direction.value === 'rtl' ? { next: 'ArrowLeft', previous: 'ArrowRight' } : { next: 'ArrowRight', previous: 'ArrowLeft' };
  const count = sections.value.length;
  let index = activeIndex.value;
  if (event.key === keys.next) index = (index + 1) % count;
  else if (event.key === keys.previous) index = (index - 1 + count) % count;
  else if (event.key === 'Home') index = 0;
  else if (event.key === 'End') index = count - 1;
  else return;
  event.preventDefault();
  activeId.value = sections.value[index].id;
  void nextTick(() => document.getElementById(sectionDomId(formId, sections.value[index].id, 'tab'))?.focus());
}

const context: AppFormContext = { formId, mode, register, unregister, isActive, isExpanded, toggle, errorCount, submit };
provide(appFormKey, context);

defineExpose({ validate, submit, goTo, next, previous, resetValidation, mode, activeSection: activeId });
</script>

<template>
  <div :id="formId" class="app-form" :class="`app-form--${mode}`" :data-presentation="mode">
    <div v-if="mode === 'tabs'" class="app-form__tabs" role="tablist" :aria-label="ui.t('formSections')" @keydown="onTabKeydown">
      <button
        v-for="section in sections"
        :id="sectionDomId(formId, section.id, 'tab')"
        :key="section.id"
        type="button"
        role="tab"
        class="app-form__tab"
        :class="{ 'app-form__tab--active': activeId === section.id, 'app-form__tab--invalid': errorCount(section.id) > 0 }"
        :aria-selected="activeId === section.id"
        :aria-controls="sectionDomId(formId, section.id, 'panel')"
        :tabindex="activeId === section.id ? 0 : -1"
        @click="goTo(section.id)"
      >
        {{ section.title }}
        <span
          v-if="errorCount(section.id)"
          class="app-form__badge"
          :aria-label="ui.t('sectionErrorCount', { count: errorCount(section.id) })"
        >
          {{ errorCount(section.id) }}
        </span>
      </button>
    </div>

    <ol v-if="mode === 'stepper'" class="app-form__steps" :aria-label="ui.t('formSections')">
      <li v-for="(section, index) in sections" :key="section.id" class="app-form__step-item">
        <button
          type="button"
          class="app-form__step"
          :class="{
            'app-form__step--active': activeId === section.id,
            'app-form__step--done': index < activeIndex,
            'app-form__step--invalid': errorCount(section.id) > 0
          }"
          :aria-current="activeId === section.id ? 'step' : undefined"
          @click="goTo(section.id)"
        >
          <span class="app-form__step-number" aria-hidden="true">{{ index + 1 }}</span>
          <span>{{ section.title }}</span>
          <span
            v-if="errorCount(section.id)"
            class="app-form__badge"
            :aria-label="ui.t('sectionErrorCount', { count: errorCount(section.id) })"
          >
            {{ errorCount(section.id) }}
          </span>
        </button>
      </li>
    </ol>

    <div class="app-form__sections">
      <slot />
    </div>

    <div class="app-form__footer">
      <template v-if="mode === 'stepper'">
        <v-btn variant="tonal" :disabled="isFirstStep" data-test="app-form-previous" @click="previous">{{ ui.t('previous') }}</v-btn>
        <span class="app-form__step-status" aria-live="polite">{{
          ui.t('stepOf', { current: activeIndex + 1, total: sections.length })
        }}</span>
        <v-btn v-if="!isLastStep" color="primary" data-test="app-form-next" @click="next">{{ ui.t('next') }}</v-btn>
      </template>
      <slot name="actions" :submit="submit" :mode="mode" :can-submit="canSubmitHere" :loading="loading">
        <v-btn v-if="canSubmitHere" color="primary" :loading="loading" data-test="app-form-submit" @click="submit">
          {{ submitLabel ?? ui.t('save') }}
        </v-btn>
      </slot>
    </div>
  </div>
</template>

<style scoped>
.app-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.app-form__tabs,
.app-form__steps {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}
.app-form__tab,
.app-form__step {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.app-form__tab--active,
.app-form__step--active {
  border-bottom-color: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-primary));
  font-weight: 600;
}
.app-form__tab:focus-visible,
.app-form__step:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
.app-form__step-number {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(var(--v-theme-on-surface), 0.08);
  font-size: 0.85em;
}
.app-form__step--active .app-form__step-number,
.app-form__step--done .app-form__step-number {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
}
.app-form__badge {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgb(var(--v-theme-error));
  color: rgb(var(--v-theme-on-error));
  font-size: 0.75em;
  line-height: 20px;
  text-align: center;
}
.app-form__sections {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.app-form__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  flex-wrap: wrap;
}
.app-form__step-status {
  margin-inline-end: auto;
  opacity: 0.75;
}
</style>
