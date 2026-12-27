# ADR 0001 — Adaptive Form System

- Status: **Accepted — first slice implemented** (2026-12-21, after user approval)
- Implemented: `AppForm`, `FormSection` (`src/components/form/`), Customizer preference
  `formPresentation` (continuous/accordion/tabs/stepper), opt-in `numeric-rules` for `MoneyInput`, a realistic
  three-section demo (`src/demo/AdaptiveFormDemo.vue`), `tests/components/AppForm.spec.ts`, browser check.
  Usage: `docs/components/ADAPTIVE_FORM.md`.
- Deviations from the proposal: section navigation chrome is AppForm's own markup (no Vuetify
  windows/panels), which keeps every section mounted without relying on eager-rendering options;
  `serverErrors` is deferred to the next slice; motion is limited to a chevron transition.

## Context

Developers build each form by hand: inconsistent section structure, navigation, error presentation and
action bars. UI Kit already has presentation-only primitives that do **not** own validation or
navigation: `UiField`, `UiFieldMessage`, `UiFormActions` (`src/components/form/`, see
`docs/components/FORM_PRESENTATION.md`) and `AppFormSection`. Vuetify 4 provides field `rules`,
`error-messages` and `VForm.validate()` returning the invalid fields' ids. The Customizer store
(`src/stores/customizer.ts`) persists UI preferences but has no form-presentation setting yet.

## Decision (proposed)

A small set of components in UI Kit; Frontend-Base consumes them. No JSON form schemas, no generated
fields, no form-wide validation schema.

- **`AppForm`** — wraps a `VForm`, provides a form context (provide/inject), coordinates whole-form
  validation, submission and navigation. Props: `presentation?` (override), `serverErrors?`
  (`Record<field, string[]>`), `beforeLeave?(sectionId) => boolean | Promise<boolean>` (business guard).
  Emits `submit` only when every section is valid and every guard passes.
- **`FormSection`** — explicit section (`id`, `title`); wraps its own nested `VForm` so it can be
  validated alone (section-level validation). Fields stay ordinary templates written by the consumer.
- **Fields** — plain Vuetify inputs or existing UI Kit inputs with field-level `:rules` (messages defined
  by the consumer next to the field). Prerequisite: make `rules` meaningful on UI Kit wrappers without
  changing their contracts. Measured 2026-12-21: `MoneyInput` passes `rules` through (attribute
  fallthrough to its `v-text-field`), but the rule receives the **formatted display string**
  (`"1,234,567"`), not the numeric model value — numeric rules such as `v => v >= 1000` would silently
  misbehave. The slice must give money rules the numeric value (e.g. an explicit `rules` prop evaluated
  against the model) with a regression test.
- **Presentation modes** — `continuous`, `accordion`, `tabs`, `stepper` (sidebar later, only if it
  proves useful). Global default from a new Customizer preference; per-form override prop. Single-section
  forms always render as `continuous`. No silent substitution of another mode.
- **One validation mechanism, mode-specific navigation** — `AppForm.validate()` runs the section
  forms, finds the first invalid field id and its section, then reveals it: accordion opens the panel,
  tabs activate the tab, stepper moves to the step, continuous scrolls; then focus the field.
- **Stepper guards** — "Next" and direct step selection call the same `canLeave(section)` = section
  validation + `beforeLeave`. Submission runs all guards in every mode, so switching mode never bypasses
  business constraints.
- **State preservation** — all sections stay mounted in every mode (eager panels/windows, `v-show`
  semantics); a mode switch only changes navigation chrome, so values, validation and dirty state are
  kept and no remount side effects (duplicate API calls) occur. To be verified per input type
  (DatePicker, Autocomplete, MoneyInput) — not assumed.
- **Motion** — CSS transitions with RTL-aware direction; none under `prefers-reduced-motion`.
- **Server errors** — `serverErrors` are applied via `error-messages` and use the same navigation.

## Vertical slice (first implementation)

`AppForm` + `FormSection` with `continuous`, `accordion`, `tabs`, `stepper`; Customizer preference;
numeric-value `numeric-rules` for `MoneyInput`; a realistic multi-section demo in Frontend-Base
(`/components`) with explicit templates; tests: field/section/form validation, first-error navigation
per mode, stepper next and direct-selection guards, mode switch preserving values/errors, reduced
motion, RTL; browser verification.

## Consequences

- Validation stays Vuetify-native and close to the field; no new validation framework.
- Existing forms keep working; migration is opt-in, form by form.
- Risk: nested `VForm` registration and focus management across Vuetify windows/panels must be proven
  by tests before the API is published.
