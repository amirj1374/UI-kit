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

## Concurrent operations

Public validate, submit, forward jumps and step navigation share a per-form lock. Calls rejected while busy resolve to false where the API returns a boolean. Tab keys, accordion toggles and previous-step controls respect the lock. Guard failures release it even if the guard throws. The action slot receives the combined loading state.

Submission remains an event. Set the parent's loading flag synchronously before awaiting the save and clear it in finally. Keep a handler guard in the parent as well. The form only owns validation and navigation. See AppForm.spec.ts and AsyncControls.spec.ts.

## AtlasTable dialog integration

FormDialog is an internal presentation shell. It supplies a close button and hosts one outer AppForm. The default actions use UiFormActions to group cancel with the validated submit, plus reset for filters. The stepper keeps navigation and only exposes submit on its last step. Busy dialogs block duplicate writes and dismissal during persistence. A view has a close action and read-only section fields.

A single section uses continuous layout. Its heading stays accessible but is visually hidden in the dialog. Multiple sections retain their headings and follow the Customizer. Inline filters use hideActions and a FormSection with hideTitle. Outside a dialog the standard AppForm submit and actions slot still work. A custom actions slot owns its buttons. See [action configuration](DATA_TABLE_V2.md#adaptive-forms-by-action).

## Action alignment

AppForm centers its footer in continuous, accordion, tabs and stepper modes. This includes direct children supplied through the actions slot. Step navigation and the progress label stay in the same centered group. Each wrapped line is centered independently. Dialogs pass align="center" to UiFormActions, including the filter reset and view close actions.

Keep layout in the library. A custom full-width wrapper controls the alignment of its own children. When using UiFormActions inside such a slot, pass align="center". Standalone UiFormActions retains its existing default. hideActions still removes the footer.

## Presentation and visual state

AppForm and FormSection own the shared styles. Use the same fields for all modes. The active Vuetify theme supplies surface, primary and error colors. Focus outlines and keyboard navigation are available independently of hover and transitions.

- Continuous sections use separated panels and title dividers. Single-section dialogs and hidden-title inline filters stay unframed.
- Accordion headers use an expanded tint, a rotating disclosure indicator and a validation count. An error takes priority over the accent color.
- Tabs wrap on narrow forms. The selected tab has an elevated surface and an underline, and keeps its error count.
- Steps show the current position with a ring and earlier steps with a check unless invalid. The check indicates navigation progress only. The heading remains available to screen readers without repeating the current step title visually. Connectors are omitted for long lists and compact multi-row layouts.

The built-in dialog close button uses an SVG path so consumers can use different icon sets. Check /components in Frontend Base with the local link, in both themes and at narrow widths.

## Field tools (working tree)

Import useFormFields, normalizeDigits, isEmptyValue and routeFieldErrors from @amirjalili1374/ui-kit/form-tools. This standalone entry avoids pulling the table or layout into a form-only page. Consumers of npm 1.13.0 need the next release for this entry.

~~~ts
const model = defineModel<{ id: number; title: string }>({ required: true });
const { field, errors } = useFormFields(model, () => props.fieldErrors);
const title = field('title');
~~~

Bind title via v-model. Replacing the model preserves sibling fields and the row ID. A changed field clears only its local error. Replace the server error map to resynchronize. routeFieldErrors(fields, knownKeys) returns fields and needsSummary. Empty or partially recognized results require a host-provided summary. Keep response parsing, cancellation policy and message selection in the consumer. Zero and false are valid values. normalizeDigits converts Persian and Arabic-Indic digits to ASCII.
