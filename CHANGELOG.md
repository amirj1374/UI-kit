# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.1.0] - 2026-12-30

### Added

- AtlasTable exposes search, resetSearch, refresh and retry and emits read-start for replacement reads.

### Fixed

- Retry preserves one-off request parameters. A missing last page triggers one bounded corrective read.
- Resetting filters clears external criteria while preserving fixed query parameters.

## [2.0.1] - 2026-12-30

### Fixed

- AtlasTable keeps the record range and active page aligned with the last successful server response while a new page is loading or has failed. Retry requests the intended page.

## [2.0.0] - 2026-12-30

### Migration

- Loading now defaults to the lazy SVG light player. Use expression-free JSON or provide a compatible player through loadPlayer for trusted advanced animations. See [Loading](docs/components/COMMON.md#loading). Hosts importing vue3-lottie directly must declare it themselves.
- Existing component exports and deprecated bootstrap helpers remain available.

### Changed

- Reduced CSS for layout, forms, navigation and PDF controls while preserving standalone style entries.
- Verify named and optional entry identity, JavaScript budgets and dark PDF styles in the packed consumer. Fail its build on direct eval.

## [1.15.0] - 2026-12-30

### Added

- Independent inputs, shared and loading entry points with ESM, CommonJS and TypeScript declarations. Existing root exports remain available.
- Eight surface styles with shared preferences, updated customizer previews and light/dark AtlasTable styling.

### Changed

- Keep the optional full animation player outside the input, shared, layout, form, table and runtime entry graphs.
- Check feature budgets and packed consumer resolution for the new entries.

## [1.14.0] - 2026-12-29

### Added

- Public layout, forms, form-tools and table entries with TypeScript declarations.
- Optional shell.css and styles/table.css split for route-level loading. Existing core.css and full styles remain available.
- AtlasTable read-error event, host message resolver and inline retry for the failed page. Failed reads retain rows, totals and selection.

### Changed

- Share icon and calendar dependencies with consumers and minify library chunks.
- Reuse field binding, digit normalization and validation helpers outside table forms.

## [1.13.0] - 2026-12-29

### Added

- AtlasTable and independent Adaptive Form examples for table workflows.

### Changed

- Refined table controls, form layouts, centered actions and theme-aware loading styles.
- Optimized library CSS and JavaScript packaging and expanded regression and performance checks.

## [1.12.0] - 2026-12-27

### Added

- Optional custom DataTable form submission through standard props and events, without changing existing CRUD behavior.

## [1.11.0] - 2026-12-27

### Added

- Generic navigation index, search, history, sidebar, menu bar, command palette, and breadcrumbs.
- Adaptive form sections with continuous, accordion, tab, and step layouts.
- Customizer form presentation preference, with compatibility for earlier preference payloads.

### Changed

- Money input offers opt-in numeric validation rules while preserving legacy display-string rules; unsafe integer input is rejected.
- Data table export preserves large integer amounts and reports export failures to users.

## [1.10.19] - 2026-09-28

### Added

- Added the `compactHeader` preference to the shared Customizer and UI profile payload.
- Added a styled header-size control to the Customizer's Surfaces/Style tab.

## [Unreleased]

### Added

- npm-based CI, packed-package consumer verification, and initial public-component tests.
- Accessible semantics for shared interactive controls and dialogs.

### Fixed

- Package-manager, lockfile, license, side-effect, lint, and documentation metadata.
- Disabled date-picker propagation and declared AppStepper event behavior.

## [1.9.0] - 2026-06-29

Build and packaging modernization for Vite 8 / Rolldown. No changes to the
public API: exported components, composables, utilities, the `install` plugin
function, TypeScript types, props, and emitted events are all unchanged.

### Fixed

- **CommonJS entry point.** The CJS bundle was emitted as `ui-kit.cjs.js`; under
  `"type": "module"` Node parsed that `.js` file as ESM, so `require()` returned
  an empty module (all exports `undefined`). The CJS bundle is now emitted as
  `ui-kit.cjs`, and `main` / `exports.require` point to it. `require()` of the
  package now resolves all exports correctly. The ESM (`import`) path was always
  correct and is unchanged.
- **`xlsx` optional dependency.** Range corrected from `^0.20.3` (not resolvable
  from the npm registry, which stops at `0.18.5`) to `^0.18.5`, and the
  duplicate/​conflicting `devDependencies` entry was removed. `xlsx` remains a
  lazy `import()` so it stays optional.
- Removed dead `:deep(...)` rules from the global `_approval.scss` stylesheet.
  `:deep()` is a Vue scoped-style feature; in a global stylesheet it compiled to
  an invalid selector that matched nothing, so removal changes no rendered output
  while clearing LightningCSS minify warnings.

### Added

- `./package.json` subpath to the `exports` map (additive; aids tooling).
- `engines` field: `"node": "^20.19.0 || >=22.12.0"` documenting the Vite 8
  toolchain requirement (advisory; npm only warns on mismatch).

### Changed

- **Vite 8 / Rolldown compatibility.** `manualChunks` converted to a function
  (Rolldown requirement); declared `output.exports: "named"` to resolve the
  mixed named/default exports warning.
- **Minifier.** Switched from terser to Rolldown's native Oxc minifier
  (`minify: 'oxc'`), preserving `console`/`debugger` stripping via
  `output.minify`. Faster builds; `terser` and the unused `sass-loader` were
  removed from devDependencies.
- **SCSS.** Migrated deprecated Sass `@import` to `@use` across `style.scss`, the
  affected partials, and two component `<style>` blocks. Generated CSS is
  functionally identical (vendor-CSS order preserved); zero Sass deprecation
  warnings.
- **`exports` map.** Reordered so the `types` condition resolves first (correct
  for `node16`/`bundler` module resolution).
- **Source maps.** Disabled for the published build (`build.sourcemap: false`,
  `declarationMap: false`) to match the existing `.npmignore` policy and remove
  dangling `sourceMappingURL` references that 404'd in consumers' devtools.

[1.9.0]: https://github.com/amirjalili1374/ui-kit/releases/tag/v1.9.0
## [1.10.20] - 2026-09-28

- Added the compact header preference to the customizer.
## [1.10.21] - 2026-09-28

- Moved the compact header control to the primary appearance tab for easier discovery.
