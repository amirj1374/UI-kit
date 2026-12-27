# UI Kit (`@amirjalili1374/ui-kit`) — agent entrypoint

Generic, reusable Vue 3 + Vuetify component library (Bun, Vite library mode). It must stay free of
application/banking logic: no auth, roles, permissions policy or endpoints of its own. Consumers (e.g.
Frontend-Base) inject HTTP clients and permission evaluators. Canonical knowledge base: `docs/`
(index: `docs/README.md`).

## How to work on a task

1. Read this file only, then pick the subsystem below.
2. Open only that subsystem's doc, then its source and direct consumers (`src/index.ts` exports).
3. Verify the doc against the current code before changing behavior (code wins).
4. Public API changes must stay backward compatible; removals only in an approved major
   (`docs/MIGRATION_NEXT_MAJOR.md`).
5. Run the subsystem tests, then `bun run validate`; update the doc in the same change.

## Subsystem map

| Subsystem | Doc | Source | Tests |
|---|---|---|---|
| Public exports | `docs/README.md` | `src/index.ts` | `tests/consumer`, `bun run test:consumer` |
| DataTable (CRUD, filters, export) | `docs/components/DATA_TABLE_V2.md`, `DATA_TABLE_V2_BEHAVIOR_CONTRACT.md` | `src/components/shared/data-table-v2/` | `tests/data-table-v2/` |
| Inputs (Money, Shamsi date, autocomplete…) | `docs/components/SHARED.md` | `src/components/shared/` | `tests/components/` |
| Form presentation | `docs/components/FORM_PRESENTATION.md` | `src/components/form/Ui*.vue` | `tests/components/FormPresentation.spec.ts` |
| Adaptive forms (AppForm, FormSection, layout modes) | `docs/components/ADAPTIVE_FORM.md`, `docs/decisions/0001-adaptive-form-system.md` | `src/components/form/{AppForm,FormSection}.vue`, `formContext.ts`, `src/demo/` | `tests/components/AppForm.spec.ts` |
| Navigation | `docs/components/NAVIGATION.md` | `src/navigation/`, `src/components/navigation/` | `tests/navigation/` |
| Layout, header, Customizer | `docs/components/LAYOUT.md`, `docs/architecture/STYLES_AND_FONTS.md` | `src/components/layout/`, `src/stores/customizer.ts` | `tests/components/AppHeader.spec.ts` |
| Loading overlay | `docs/components/COMMON.md` | `src/components/Loading.vue` | `tests/components/Loading.spec.ts` |
| Platform context (locale, messages, icons, permissions) | `docs/PLATFORM_FOUNDATIONS.md` | `src/platform/` | `tests/components/*` |
| Localization (`ui.t` catalog), diagnostics sink | `docs/architecture/LOCALIZATION.md` | `src/platform/defaults.ts`, `src/platform/types/messages.ts`, `src/utils/diagnostics.ts` | `tests/quality/ui-text-localization.spec.ts` |
| Money values, precision | `docs/architecture/MONEY_PRECISION.md` | `MoneyInput.vue`, `src/utils/number-formatter.ts`, `data-table-v2/moneyExport.ts` | `tests/components/MoneyInputRules.spec.ts`, `tests/data-table-v2/money-precision.spec.ts` |
| Validation utilities | `docs/utils/VALIDATION.md` | `src/validators/`, `src/utils/NationalCodeValidator.ts` | `src/validators/*.spec.ts`, `tests/components/NationalCodeRule.vuetify.spec.ts` |
| Styles, fonts | `docs/architecture/STYLES_AND_FONTS.md` | `src/scss/`, `vite.config.ts` (font plugin) | `bun run test:consumer` |
| Excel export security | `docs/security/EXCEL.md` | DataTable export | `tests/data-table-v2/excel-roundtrip.spec.ts`, `server-export.spec.ts`, `tests/quality/xlsx-write-only.spec.ts` |
| Independence guards | `docs/MIGRATION_NEXT_MAJOR.md` | deprecated auth/bootstrap modules | `tests/quality/independence.spec.ts` |
| Build, release | `docs/development/BUILD_AND_RELEASE.md` | `vite.config.ts`, `scripts/` | `bun run validate` |

## Navigation and consumer integration

- UI Kit owns generic navigation behavior. Frontend-Base owns banking menus, routes, access requirements, authentication, demo fixtures and business validation. Consumers inject HTTP clients and access evaluators.
- Use package-root imports and the documented CSS export. Verify public changes with the packed consumer. For Frontend-Base development, link the built UI Kit dist.
- Verify implementation against source and tests. The first Adaptive Form slice is implemented, and server error integration remains deferred in ADR 0001.


## Non-negotiables

- Generic only: no banking rules, roles, permission strings or endpoints.
- Components must not depend on consumer-defined icon aliases (use built-ins or `svg:` + `@mdi/js`).
- User-facing strings come from the platform messages (`ui.t(...)`), default locale `fa-IR`, RTL-safe.
- Never publish without approval; keep `bun.lock` committed.

## Model selection (owner preference; never overrides system or tool restrictions)

- **Opus** (`claude-opus-5-5`): shared UI Kit infrastructure (AppForm/FormSection, platform, DataTable
  core, build/packaging), architecture, security-sensitive changes, complex debugging.
- **Fable** (owner's default `claude-fable-5-1`; this build also lists `claude-fable-5-2`): component
  styling and routine component work that does not change shared infrastructure contracts.
- The active session model is switched by the user (`/model <id>`); an agent must not claim a switch it
  cannot verify.
