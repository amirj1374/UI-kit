# UI Kit Documentation

For new routes, start with [feature imports](development/BUILD_AND_RELEASE.md#feature-imports) and the [table contract](components/DATA_TABLE_V2_BEHAVIOR_CONTRACT.md).

Welcome to the `@amirjalili1374/ui-kit` documentation. This library provides a comprehensive set of reusable Vue 3 components, composables, utilities, and plugins.

## Table of Contents

### Components
- [Layout Components](./components/LAYOUT.md) - AppHeader, AppSidebar, AppLayout
- [Navigation contract](./components/NAVIGATION.md)
- [Shared Components](./components/SHARED.md) - AtlasTable (CustomDataTable), CustomAutocomplete, and more
- [Common Components](./components/COMMON.md) - AppStepper, Loading

### Composables
- [Data Table Composables](./composables/DATA_TABLE.md) - useDataTable, useTableActions, useTableHeaders, useTableSelection

### Architecture, development, security, decisions
- [Styles, fonts and the global CSS contract](./architecture/STYLES_AND_FONTS.md)
- [Money values and numeric precision](./architecture/MONEY_PRECISION.md)
- [Localization contract (`ui.t`, message catalog)](./architecture/LOCALIZATION.md)
- [Build, verification and release](./development/BUILD_AND_RELEASE.md)
- [Navigation and Adaptive Form release plan](./development/NAVIGATION_RELEASE_PLAN.md)
- [Excel export security](./security/EXCEL.md)
- [Next major: deprecated exports and migration](./MIGRATION_NEXT_MAJOR.md)
- [ADR 0001 — Adaptive Form System (first slice implemented)](./decisions/0001-adaptive-form-system.md)
- [Adaptive forms: `AppForm` / `FormSection` usage](./components/ADAPTIVE_FORM.md)
- [ADR 0002 — Lint and format toolchain (accepted; ESLint rule block blocked)](./decisions/0002-lint-format-toolchain.md)

### Utilities
- [App Bootstrap](./utils/APP_BOOTSTRAP.md) - **Deprecated** (application-specific; see MIGRATION_NEXT_MAJOR.md)
- [Migrating to App Bootstrap](./utils/APP_BOOTSTRAP_MIGRATION.md) - **Deprecated** with App Bootstrap
- [Date Utilities](./utils/DATE.md) - Date conversion utilities
- [Number Utilities](./utils/NUMBER.md) - Number formatting utilities
- [Greeting Utilities](./utils/GREETING.md) - Time-based greeting utilities
- [Validation Utilities](./utils/VALIDATION.md) - National code validation
- [HTTP Utilities](./utils/HTTP.md) - Axios injection (`configureAxiosInstance`, supported); fetch wrapper **deprecated**

### Plugins
- [Keycloak Plugin](./plugins/KEYCLOAK.md) - **Deprecated** (application-specific; see MIGRATION_NEXT_MAJOR.md)

### Directives
- [Directives](./directives/README.md) - v-digit-limit directive

## Quick Start

```bash
npm install @amirjalili1374/ui-kit
```

```typescript
import { createApp } from 'vue'
import { createVuetify } from 'vuetify'
import '@amirjalili1374/ui-kit/dist/style.css'
import UiKit from '@amirjalili1374/ui-kit'

const app = createApp(App)
const vuetify = createVuetify({ /* ... */ })

app.use(vuetify)
app.use(UiKit)
app.mount('#app')
```

## Installation

See the main [README.md](../README.md) for detailed installation instructions.

