# Localization contract

UI Kit is generic: it must not decide the application's language. All user-facing text in generic
components comes from one small message catalog — no i18n library.

## How it works

- Catalog: `src/platform/defaults.ts` (`defaultMessages['fa-IR']`, `defaultMessages['en-US']`); keys are
  typed by `UiMessages` (`src/platform/types/messages.ts`).
- Lookup: `const ui = useUiKit(); ui.t('pageOf', { page: 2, total: 5 })`. `{name}` placeholders are
  interpolated. The language is chosen from `locale` (`fa*` → `fa-IR`, anything else → `en-US`).
- Default locale: `fa-IR` (so Persian applications need no configuration).
- Consumers override any message per locale:

```ts
app.use(UiKitPlugin, {
  locale: 'fa-IR',
  messages: { 'fa-IR': { exportFailed: 'گزارش ساخته نشد. دوباره تلاش کنید.' } }
});
```

- `useUiKit()` works inside components and composables; outside a component setup (e.g. unit tests) it
  returns the default context. Composables capture the context during setup so later callbacks still
  use the host's locale.

## Rules for contributors

- Never hard-code user-visible text (labels, aria-labels, titles, snackbar/alert messages) in a generic
  component: add a key to `UiMessages` and **both** catalogs.
- Developer diagnostics are not user text: send them to `src/utils/diagnostics.ts`
  (`reportError`/`reportWarning`), never to the UI.
- Exception: the Customizer components keep their documented `language` prop with paired fa/en label maps.

## Guard

`tests/quality/ui-text-localization.spec.ts` fails if a generic component or composable contains
Persian text outside comments, if the two catalogs differ in keys or placeholders, or if lookup /
interpolation / overrides break.
