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
