# Adaptive Form System — `AppForm` and `FormSection`

Status: first slice implemented (2026-12-21), see ADR `docs/decisions/0001-adaptive-form-system.md`.

## Division of responsibility

| Consumer (your component) | UI Kit |
|---|---|
| Field templates, `v-model`, each field's `rules` and messages | Validation coordination across sections |
| Business guard `beforeLeave(sectionId)` (optional) | Error counts per section, revealing and focusing the first invalid field |
| What happens on `@submit` (API call, etc.) | Section navigation (tabs, steps, accordion) and layout switching |

No JSON schemas, no generated fields, no form-wide validation schema.

## Usage

```vue
<script setup lang="ts">
import { reactive } from 'vue';
import { AppForm, FormSection, MoneyInput } from '@amirjalili1374/ui-kit';

const model = reactive({ fullName: '', amount: null as number | null });
const required = (message: string) => (v: unknown) => (v !== null && v !== '' && v !== undefined) || message;
</script>

<template>
  <AppForm submit-label="ثبت" @submit="save(model)">
    <FormSection id="identity" title="اطلاعات هویتی">
      <v-text-field v-model="model.fullName" label="نام" :rules="[required('نام الزامی است.')]" />
    </FormSection>
    <FormSection id="amount" title="مبلغ">
      <MoneyInput
        v-model="model.amount"
        :empty-value="null"
        label="مبلغ"
        :numeric-rules="[(v) => v !== null || 'مبلغ الزامی است.', (v) => v === null || v >= 1000000 || 'حداقل ۱٬۰۰۰٬۰۰۰']"
      />
    </FormSection>
  </AppForm>
</template>
```

A realistic three-section example: `src/demo/AdaptiveFormDemo.vue` (run `bun run dev` in UI Kit).

## Presentation modes

`continuous` (default), `accordion`, `tabs`, `stepper`.

- **Global:** the Customizer preference `formPresentation` (store `SET_FORM_PRESENTATION`, Customizer panel
  "Form layout"). It is part of the saved preference payload; older payloads load as `continuous`.
- The public `CustomizerPreferences` input keeps `formPresentation` optional for older typed consumers; parsing always resolves a concrete value.
- **Per form:** `<AppForm presentation="stepper">` overrides the preference.
- A form with a single section always renders `continuous`.
- **Switching keeps state:** every section stays mounted (hidden with `v-show`), so values, field
  instances and validation messages survive any switch.

## Validation and navigation

- `submit` (button or `exposed.submit()`): validates every section in order; if anything is invalid it
  reveals the first invalid section in the current mode (selects the tab/step, opens the accordion panel)
  and focuses the first invalid field. Then every `beforeLeave(sectionId)` guard must pass (in every
  mode, so switching layout never bypasses a business rule). Only then `@submit` is emitted.
- **Stepper:** "Next" and selecting a later step run the same guard for each step being left (section
  validation + `beforeLeave`); going back is always allowed. Submit appears on the last step.
- **Tabs / accordion:** free navigation; validation runs on submit.
- Invalid sections show an error count on their tab, step or accordion header.

Exposed methods: `validate()`, `submit()`, `goTo(id)`, `next()`, `previous()`, `resetValidation()`.
Events: `submit`, `section-change`. Slot `actions` replaces the submit button
(`{ submit, mode, canSubmit, loading }`).

## Accessibility and RTL

Tabs use `role="tablist"`/`tab`/`tabpanel` with `aria-selected`/`aria-controls` and arrow keys in reading
direction (RTL: ArrowLeft = next), Home/End. Steps use `aria-current="step"` and a live "Step x of y"
status. Accordion headers are buttons with `aria-expanded`/`aria-controls`. Error counts have localized
labels (`ui.t`). No animation beyond a chevron transition, which is disabled under
`prefers-reduced-motion`.

## Not in this slice (next)

- `serverErrors` (map server validation errors onto fields).
- Frontend-Base adoption: it consumes the published UI Kit package, so the demo there waits for an
  approved UI Kit release.
- Wrapper inputs other than `MoneyInput` were not audited for `rules` pass-through (`ShamsiDatePicker`,
  `CustomAutocomplete` accept `rules`; verify per input when migrating a form).
