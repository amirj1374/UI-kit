# Styles, fonts and the global CSS contract

## Global CSS contract (intentional)

`dist/style.css` is global by design: it carries the theme/Customizer infrastructure the consuming app
relies on. Rescoping it would change consumers' appearance, so it is a documented contract, not a leak
(changing it is a next-major decision):

- CSS variables on `html`/`:root`: `--app-text-field-radius`, `--app-text-scale`, `--ui-*` tokens,
  `--font-theme` (body `font-family`).
- Customizer state as attributes on `<html>`: `data-ui-density`, `data-text-field-variant`,
  `data-surface-style`, `data-theme-mode`, which restyle Vuetify inputs, overlays and cards.
- Vuetify overrides (`.v-*` selectors), number-input spinner removal, page wrapper transitions.

Component-specific styles live in CSS or SCSS files alongside their components and retain `scoped` via `style src`. Global styles remain global, including the separate global blocks of components that need them. `tests/quality/external-styles.spec.ts` guards against embedded static styles; data-driven style bindings remain supported.

## Fonts

| Family (CSS) | Shipped by | Source file |
|---|---|---|
| `vazir` (default) | UI Kit | `src/assets/fonts/Vazir-Medium-FD.woff` |
| `iranSans` | UI Kit | `IRANSansWeb.ttf` |
| `kalamehLight` | UI Kit | `kalamehRegular.woff` |
| `yekanLight` | UI Kit | `BYekan.woff` |
| `vazirmatn`, `sahel`, `samim`, `IranNastaliq` | **consumer** (`@font-face` in the app) | — |

The Customizer (`src/components/layout/AppCustomizer.vue`) offers all eight; selecting one sets
`--font-theme`. Declarations: `src/scss/layout/_container.scss` (`src/assets/styles/fonts.scss` is not
imported by the library).

Library mode always inlines CSS assets, so the build plugin `ui-kit:extract-inline-fonts`
(`vite.config.ts`) moves every embedded font out of `style.css` into `dist/fonts/font-<hash>.<ext>`
(unchanged bytes) with relative `url(./fonts/…)`. Browsers then download only the family in use.
Result: `style.css` 368,646 → 100,818 bytes. Consumers' bundlers copy the font files automatically
(verified by `bun run test:consumer`).

A consumer may declare `@font-face` for the same family names (Frontend-Base does, with `woff2`); the
consumer's declaration then wins and UI Kit's file is never fetched.

## CSS ownership and regression checks

The full CSS export includes the PerfectScrollbar base from `src/scss/style.scss`. A consumer of that export should import Vuetify itself and avoid a second PerfectScrollbar stylesheet. The scrollbar JS plugin remains necessary.

The global styles of CustomDataTableV2 (AtlasTable) and AppStepper own the VCustomDataTable and VStepper partials. Do not also load them from the Sass aggregator. AppStepper is separate from the stepped Adaptive Form. In the packed consumer test, each mobile layout at 600px must be present once. Keep the responsive page margin on .action-buttons separate from the table's flex rule.

Shared focus rings, spinner animation and reduced-motion overrides live in `foundation/_tokens.scss`. The quality tests check their declarations. For visual review compare identical fixtures at 600/601 and 959/960px, both themes and RTL, including keyboard focus, reduced motion, table actions and pagination, form modes, AppStepper and scrollbar rails. CSS structure checks alone do not verify rendered pixels.

## Choosing a CSS entry

Existing consumers can keep importing `@amirjalili1374/ui-kit/dist/style.css`. It includes every component. Import it only once. To opt into modular CSS, replace that import with the base and only the optional styles used by your app.

```ts
import '@amirjalili1374/ui-kit/core.css';
```

| Feature | Additional import in its page or feature entry |
| --- | --- |
| UiChat primitives | `import '@amirjalili1374/ui-kit/styles/chat.css'` |
| PdfViewer | `import '@amirjalili1374/ui-kit/styles/pdf-viewer.css'` |
| AppStepper | `import '@amirjalili1374/ui-kit/styles/stepper.css'` |

Use static CSS imports in the same lazy page as the component. This lets Vite load the styles with the feature. Avoid mixing full and modular imports. Prefer the full stylesheet when all features are needed at startup. The stepped layout inside Adaptive Form and AtlasTable are in core. AppStepper's global badge classes belong to stepper.css. The external highlight.js theme imported by UiChatMarkdown remains separate.

The library build partitions the final stylesheet after extracting fonts. It keeps core.css beside style.css so relative font URLs work. Vue scope IDs and media queries come from the same build. Keep new optional rules under their existing class prefixes. Mixed selectors and media groups default to core for safety. Check the CSS guard if a new rule crosses groups. The packed consumer verifies that the split files preserve the full set of rules, public paths and fonts.

## Shared defaults

The core.css entry owns the shared button, card, shadow, tab, topbar and dashboard partials. A consuming application should import Vuetify once and core.css once. Keep application-specific surface overrides in the consumer. Check the dashboard and table views in light and dark themes before changing precedence.

## Route-level table styles

Import @amirjalili1374/ui-kit/shell.css once after Vuetify and @amirjalili1374/ui-kit/styles/table.css next to the first AtlasTable import of each lazy feature. Include lookup dialogs and settings. Vite deduplicates common imports. Mixed selectors and shared media rules stay in the shell. Consumers already using core.css or style.css need no additional table import.

The effective executive light and dark root colors belong to _SurfaceStyles.scss. Avoid prefixing a local descendant with :global(...) in scoped Vue CSS. The compiled selector can target the root alone. The bundle check rejects duplicate dark executive root rules.

## Workspace surface styles

SURFACE_STYLES in src/utils/customizerPreferences.ts defines the shared order and accepted persisted IDs. The store, parser and Customizer use the same list. Keep the existing IDs premium-executive (default), elevated, rounded and tonal. The additional styles are minimal, precision, monochrome and glass. The Persian label for tonal is now ملایم.

Mount the Customizer once. Apply surface- followed by the current ID to the application root. The host owns drawer geometry and page gutters. The kit supplies radii, elevation, table background, header contrast and spacing. Use --ui-row, --ui-row-pad, --ui-cell-space and --ui-stripe for table density without changing page size. Preserve keyboard focus, sort, selected rows, field radius and semantic action colors. Desktop value cells expose data-column using the column key. Use .atlas-create and .atlas-refresh to style toolbar actions independently of their position.

Exercise all eight choices in both theme modes and a narrow viewport. Verify that changing the style leaves open forms and rows mounted and does not issue a request. Run bun run validate and verify the actual packed library in a consumer because dev links are ignored in release builds.
