<script setup lang="ts">
import { computed, inject, nextTick, provide, reactive, ref, shallowRef, useId, watch } from 'vue';
import { getActivePinia } from 'pinia';
import { useUiKit } from '../../platform/uiKit';
import { useCustomizerStore } from '../../stores/customizer';
import type { FormPresentation } from '../../utils/customizerPreferences';
import UiFormActions from './UiFormActions.vue';
import {
  formDialogKey,
  appFormKey,
  sectionDomId,
  type AppFormContext,
  type FormSectionRegistration,
  type SectionValidation
} from './formContext';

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
    hideActions?: boolean;
    loading?: boolean;
  }>(),
  { presentation: undefined, beforeLeave: undefined, submitLabel: undefined, loading: false }
);

const emit = defineEmits<{
  submit: [];
  'section-change': [sectionId: string];
}>();

const ui = useUiKit();
const host = inject(formDialogKey, null);
provide(formDialogKey, null);
const formId = `app-form-${useId()}`;
const customizer = getActivePinia() ? useCustomizerStore() : null;

const sections = shallowRef<FormSectionRegistration[]>([]);
const activeId = ref<string | null>(null);
const expanded = reactive(new Set<string>());
const errors = reactive<Record<string, number>>({});
const operation = ref<'idle' | 'navigating' | 'submitting' | 'validating'>('idle');
const busy = computed(() => props.loading || host?.busy || operation.value !== 'idle');
async function runExclusive(kind: Exclude<typeof operation.value, 'idle'>, run: () => Promise<boolean>) {
  if (busy.value) return false;
  operation.value = kind;
  try {
    return await run();
  } finally {
    operation.value = 'idle';
  }
}
function validate() {
  return runExclusive('validating', validateAll);
}
function goTo(sectionId: string) {
  return runExclusive('navigating', () => navigate(sectionId));
}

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
  if (busy.value) return;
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
async function validateAll(): Promise<boolean> {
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
async function navigate(sectionId: string): Promise<boolean> {
  const target = sections.value.findIndex((section) => section.id === sectionId);
  if (target < 0) return false;
  if (mode.value === 'stepper' && target > activeIndex.value) {
    for (let index = Math.max(0, activeIndex.value); index < target; index++) {
      if (!(await canLeave(sections.value[index].id))) return false;
    }
  }
  if (props.loading) return false;
  await reveal(sectionId);
  return true;
}

async function next() {
  const following = sections.value[activeIndex.value + 1];
  return following ? goTo(following.id) : false;
}

function previous() {
  if (busy.value) return;
  const preceding = sections.value[activeIndex.value - 1];
  if (preceding) void goTo(preceding.id);
}

/** Validates everything and runs every section guard in every mode, then emits `submit`. */
async function submit(): Promise<boolean> {
  if (host?.readOnly) return false;
  return runExclusive('submitting', async () => {
    if (!(await validateAll()) || props.loading) return false;
    if (props.beforeLeave) {
      for (const section of sections.value) {
        if (!(await props.beforeLeave(section.id))) {
          await reveal(section.id);
          return false;
        }
      }
    }
    if (props.loading || host?.busy) return false;
    emit('submit');
    return true;
  });
}

function resetValidation() {
  for (const section of sections.value) section.resetValidation();
  for (const id of Object.keys(errors)) delete errors[id];
}

function onTabKeydown(event: KeyboardEvent) {
  if (busy.value) return;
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

const context: AppFormContext = {
  formId,
  mode,
  get singleInDialog() {
    return !!host && sections.value.length === 1;
  },
  get readOnly() {
    return !!host?.readOnly;
  },
  register,
  unregister,
  isActive,
  isExpanded,
  toggle,
  errorCount,
  submit
};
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
        :aria-disabled="busy"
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
      <li
        v-for="(section, index) in sections"
        :key="section.id"
        class="app-form__step-item"
        :class="{ 'app-form__step-item--done': index < activeIndex }"
      >
        <button
          type="button"
          class="app-form__step"
          :class="{
            'app-form__step--active': activeId === section.id,
            'app-form__step--done': index < activeIndex,
            'app-form__step--invalid': errorCount(section.id) > 0
          }"
          :aria-disabled="busy"
          :aria-current="activeId === section.id ? 'step' : undefined"
          @click="goTo(section.id)"
        >
          <span class="app-form__step-number" aria-hidden="true"
            ><span v-if="index < activeIndex && !errorCount(section.id)" class="app-form__step-check" /><template v-else>{{
              index + 1
            }}</template></span
          >
          <span class="app-form__step-caption"
            ><span>{{ section.title }}</span>
            <span
              v-if="errorCount(section.id)"
              class="app-form__badge"
              :aria-label="ui.t('sectionErrorCount', { count: errorCount(section.id) })"
            >
              {{ errorCount(section.id) }}
            </span>
          </span>
        </button>
      </li>
    </ol>

    <div class="app-form__sections">
      <slot />
    </div>

    <div v-if="!hideActions" class="app-form__footer">
      <template v-if="mode === 'stepper'">
        <v-btn variant="tonal" :disabled="isFirstStep || busy" data-test="app-form-previous" @click="previous">{{
          ui.t('previous')
        }}</v-btn>
        <span class="app-form__step-status" aria-live="polite">{{
          ui.t('stepOf', { current: activeIndex + 1, total: sections.length })
        }}</span>
        <v-btn v-if="!isLastStep" color="primary" :disabled="busy" data-test="app-form-next" @click="next">{{ ui.t('next') }}</v-btn>
      </template>
      <slot name="actions" :submit="submit" :mode="mode" :can-submit="canSubmitHere && !busy" :loading="busy">
        <UiFormActions v-if="host" align="center">
          <v-btn v-if="host.reset" variant="text" :disabled="busy" @click="host.reset()">{{ ui.t('resetFilters') }}</v-btn>
          <v-btn variant="tonal" :disabled="busy" @click="host.cancel()">{{ ui.t(host.readOnly ? 'close' : 'cancel') }}</v-btn>
          <v-btn
            v-if="canSubmitHere && !host.readOnly"
            color="primary"
            :disabled="busy"
            :loading="loading || host.busy"
            data-test="dialog-submit"
            @click="submit"
            >{{ submitLabel ?? host.label ?? ui.t('save') }}</v-btn
          >
        </UiFormActions>
        <v-btn v-else-if="canSubmitHere" color="primary" :disabled="busy" :loading="loading" data-test="app-form-submit" @click="submit">
          {{ submitLabel ?? ui.t('save') }}
        </v-btn>
      </slot>
    </div>
  </div>
</template>

<style scoped src="@/components/form/AppForm.css"></style>
