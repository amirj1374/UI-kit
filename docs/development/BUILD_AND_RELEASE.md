# Build, verification and release

## Commands

| Purpose | Command |
|---|---|
| Install (reproducible) | `bun install --frozen-lockfile` |
| Lint / format / typecheck | `bun run lint:check`, `bun run format:check` (`src/`), `bun run typecheck` |
| Tests / coverage | `bun run test`, `bun run test:coverage` |
| Library build | `bun run build:lib` = typecheck → `BUILD_LIB=true vite build` → `build:types` |
| Packed consumer check | `bun run test:consumer` (after `build:lib`) |
| Everything (also `prepublishOnly`, CI) | `bun run validate` = lint → format check → typecheck → coverage → `build:lib` → `perf:check` → `test:consumer` |
| Watch build for a linked consumer | `bun run dev:link` (Frontend-Base: `docs/development/UI_KIT_LOCAL_LINK.md`) |

## What the library build does

- Entry `src/index.ts` → `dist/ui-kit.es.js` and `dist/ui-kit.cjs`; shared chunks and full plus modular CSS.
- Externals (provided by the consumer): `vue`, `vue-router`, `pinia`, `vuetify/*`, `axios`,
  `@vueuse/core`, `@tabler/icons-vue`, `xlsx`, `lottie-web/build/player/lottie_light`, `vue3-perfect-scrollbar`, `markdown-it`,
  `highlight.js/*`, `vue3-persian-datetime-picker`, `@dsb-norge/vue-keycloak-js`.
- Heavy optional runtimes are imported lazily: `xlsx` (Excel export), `lottie-web/build/player/lottie_light` (`Loading`).
- Fonts are extracted from CSS into `dist/fonts/` (`docs/architecture/STYLES_AND_FONTS.md`).
- `build:types` emits declarations (`tsconfig.lib.json`) and `scripts/rewrite-declaration-aliases.mjs`
  replaces internal `@/` imports with relative paths.

## Packed consumer verification (`scripts/verify-packed-package.mjs`)

Packs the package, installs it into the fixture `tests/consumer`, runs its typecheck and Vite build, and
asserts: ESM/CJS resolution; required files; no `src/`; no unresolved `@/` in declarations; no
application permission store; CSS exposed via `exports`; semantic tokens; no base64 fonts; all four kit
`@font-face` families; every font file present; the consumer build emitted the fonts.

## Release

Publishing is manual and requires approval. `prepublishOnly` runs `validate`. Bump the version in
`package.json`, update `CHANGELOG.md`, then publish. Consumers pin the exact version.

## Performance checks

Run bun run build:lib before bun run perf:check. Validation checks the root ES static graph as one gzip stream and full CSS with ceilings of 90,000 and 22,000 bytes. Separate per-file and feature checks are described below. Keep tool versions fixed for comparisons. Independent Node gzip measurements before and after phase 3.1 were 84,662 → 84,801 bytes for JS and 20,305 → 20,257 for CSS.

Run bun run perf:table after building. Open the printed loopback address in desktop Chrome and use the run button. Stop with Ctrl+C. The server bundles dist and local peers in memory. The six-column fixture warms up once and reports medians of three trials. Action means sorting on paged data or selecting the last 100 rows in the selection case. Ignore action on unpaged fixtures. Replacement copies the array only. Measurements include Vue updates and forced layout, excluding network and paint.

Phase 3.1 reference on Chrome at 1889 px with Frontend-Base peers. Values in milliseconds.

| Fixture | Mount before → after | Action before → after | Replace before → after |
|---|---:|---:|---:|
| 10k, page 25 | 81 → 74 | 84 → 73 | 27 → 25 |
| 50k, page 25 | 111 → 99 | 107 → 89 | 80 → 82 |
| 100 unpaged | 386 → 222 | — | 89 → 67 |
| 300 unpaged | 981 → 877 | — | 285 → 245 |
| 10k, 100 selected | 102 → 88 | 390 → 27 | 642 → 30 |

The original harness counted all page elements (6,243 → 3,142 at 100 unpaged rows). The reusable harness counts only descendants of #app to exclude controls. For a separate approximate memory sample run await window.memoryTest() in a fresh supported, isolated Chrome page. Baseline, mounted with 200 rows, and after unmount were 23.3 / 129.3 / 23.3 MB before and 25.2 / 113.3 / 25.0 MB after. Single samples cannot establish leak freedom. Timing and memory vary by environment and are advisory.

### Short-cell rendering benchmark

Chrome at 1889 px with the same six-column fixture before and after the cell change. Three-trial medians in milliseconds, local library and peers. The cell comparison preceded the final filter and key module extraction.

| Case | Before | After |
|---|---:|---:|
| Mount 100 unpaged rows | 366 | 17 |
| Mount 300 unpaged rows | 976 | 45 |
| Replace 300 unpaged rows | 298 | 15 |
| Mount 10k rows, page 25 | 71 | 18 |
| Select 100 of 10k | 34 | 9 |
| Sort 50k rows | 94 | 125 |

Repeating the 50k sort seven times gave medians of 136 and 143 ms with overlapping ranges. No demonstrated improvement for that case. The DOM count at 300 rows stayed at 5,733 descendants. Avoiding mounted tooltip components on short values accounts for work removed without removing visible content. The single baseline/mounted/unmounted page memory sample at 200 rows was 20.6/109.0/20.7 MB before and 13.2/20.4/12.9 MB after. The figures depend on environment and cell content. Long values can still require tooltips. These measurements do not measure production latency or prove leak freedom.

### Browser regression

After bun run build:lib and bun run perf:table, open the printed loopback URL at desktop width. Run each command separately in the console and wait for completion. These fixtures are excluded from library exports.

- await window.serverTest() uses a real loopback HTTP endpoint with 63 synthetic rows. It verifies six reads of size 25, zero-based pages 0, 2, 0, 1, 0, 0, the 13-row last page, ascending order across pages, descending order and clearing sort. A wrong page, order or read count rejects the promise.
- await window.measure() includes 10k, 50k and 100k client rows. A local Chrome run rendered 25 rows and 555 DOM elements for each. Median mount/sort/array replacement in milliseconds was 16/12/9, 67/119/78 and 89/133/120 respectively. The fixture starts in reverse numeric order. Timing depends on hardware and data distribution. Prefer server paging for very large datasets when supported.
- After warmup and await window.clearBench(), take a Chrome heap snapshot, run await window.stressTable(), let the UI settle and take another snapshot. Compare retained fixture strings and DOM counts after collection. Ten 100k-row cycles returned to 12 document elements each time on the local run. Summed heap snapshot node self sizes were 22.36 MB before and 22.55 MB after. No matching synthetic row strings remained. This isolated check does not prove application-wide leak freedom.

### Type and lint checks (2026-12-28)

The TypeScript unused-variable rule owns TS and Vue diagnostics. The core rule still checks JavaScript. The earlier total of 479 included 187 declaration-only reports and four duplicate diagnostics. Stage one left 181 explicit-any warnings. Stage two replaced those annotations with row and model generics, library types and unknown values narrowed at use sites. The lint:check script enforces zero warnings. The packed consumer exercises autocomplete models and typed row callbacks against the built declarations. The historical comparison in ADR 0002 reflects an earlier revision.

The main vue-tsc check now includes tests/data-table-v2. Keep tsconfig.lib.json scoped to the library. The test harness derives the exposed wrapper and inline-filter slot contract from the Vue component, and supplies an Axios instance with mocked methods and a rejecting adapter. The test suites and fixture files should remain free of explicit-any. Run bun run validate, including packed consumer verification, after changing public component types.

## CSS budget diagnostics

Run `bun run perf:check` after building. To compare against a saved, uncompressed style.css outside dist, run `bun scripts/perf-check.mjs <baseline.css>`. The delta uses the same Bun gzip implementation for both files. Warnings begin at 90% and 95%. The full CSS limit remains 22,000 gzip bytes. Exact duplicate top-level style rules or media blocks fail the check. Review the cascade at source, the audit does not rewrite CSS. The per-family report groups each compiled block by its first matching pattern. Mixed blocks make these estimates approximate and isolated gzip sizes are not additive.

Phase 1 with Bun 1.4.0 reduced raw CSS from 127,659 to 126,406 bytes and gzip from 21,920 to 21,661 bytes. Removing duplicate mobile blocks saved 246 gzip bytes and grouping matching focus and motion styles saved another 13. This still triggers the 95% warning.

## Shared runtime dependencies

The JS budget check warns from 95% of 90,000 gzip bytes. Keep axios and vue3-perfect-scrollbar external in library builds. A linked consumer can resolve separate copies from sibling node_modules even for matching versions. Resolve these packages from the consuming app in Vite and Vitest, then check the output graph. The app still owns its configured HTTP client and plugin installation.

To verify a same-version build without publishing, run `bun pm pack --ignore-scripts` after building, then install the actual archive in an isolated consumer and compare the extracted entry with dist. Confirm both the consumer's startup budget and the independent library limit. JS 1 measured 88,008 gzip bytes for the ES library entry.

## Modular CSS release checks

The Vite config and build helper are typechecked by `bun run typecheck`. The library build emits the original style.css and four modular assets from the same CSS. Package exports and sideEffects must include all four. Keep `bun run perf:check` and `bun run test:consumer` in the release checks. The latter builds the temporary consumer twice, once with the full import and once using modular imports.

| CSS entry | Measured gzip bytes | Budget |
| --- | ---: | ---: |
| Full compatibility file | 21,661 | 22,000 |
| Core | 18,566 | 19,800 |
| Chat | 2,473 | 2,700 |
| PDF | 768 | 900 |
| AppStepper | 1,083 | 1,200 |
| Four modular requests combined | 22,890 | 24,000 |

These Bun 1.4.0 measurements exclude fonts and external CSS. Modular files trade 1,229 extra gzip bytes when all four are fetched for a 3,095 byte reduction when only core is needed.

## JS entry points and budgets (P1–P7)

The root import, default install and component names remain available. Ship the entire dist directory. The ESM and CommonJS entry files now reference generated chunks. Consumers must not pin or copy a single hashed filename. The ESM and CommonJS exports share implementations within each module format.

| Public subpath | Contents | Static library gzip | Limit |
| --- | --- | ---: | ---: |
| `/runtime` | install, UiKitPlugin, createUiKit, useUiKit, useCustomizerStore | 8,977 | 10,000 |
| `/utils` | number formatting, greetings, national code helpers | 2,002 | 2,200 |
| `/form-tools` | field binding, error routing, digit and empty-value helpers | 713 | 1,500 |
| `/chat` | all chat primitives, including Markdown | 5,205 | 6,000 |
| `/pdf-viewer` | PdfViewer | 10,160 | 11,000 |
| `/stepper` | standalone AppStepper | 1,787 | 2,100 |

For a lazy feature import the component and its matching CSS from the feature page. For example, inside a route loaded with dynamic import:

```ts
import { PdfViewer } from '@amirjalili1374/ui-kit/pdf-viewer';
import '@amirjalili1374/ui-kit/styles/pdf-viewer.css';
```

The optional JS entries are synchronous when imported. Route-level loading keeps first render semantics intact. Chat brings its existing Markdown renderer, syntax languages and theme. PDF continues using an iframe. Excel client export loads SheetJS and writeWorkbook in parallel only for non-empty client exports. Its writer is separately capped at 2,000 bytes. Keep the stale-source guard after both imports. The server export path bypasses both.

Bun 1.4.0 measurements exclude external npm dependencies. Each entry counts its static imports once, so do not sum overlapping rows. The pre-split ES file was 88,008 bytes. After A1–A9 the root static graph is 88,786 as one gzip stream (90,000 ceiling) or 91,487 as separate streams (95,000 ceiling). All public JS files including form-tools and the lazy writer total 94,081 compressed separately (97,000 ceiling). The separate limits account for compression overhead. Consumer startup and route checks are essential to evaluate savings.

The single-stream static graph is a size comparison, not a network transfer measurement. The graph scanner follows the current flat relative Vite chunk layout. Review the scanner when changing output paths. Main CSS is 18,563 bytes, full CSS 21,740. Customizer header/sidebar previews share identical declarations. Optional blocks can move as Vite orders chunks. Check the packed consumer and RTL visual fixtures when changing styles.

## A1–A9 measurements

Relative to 3a8d5c5 the main graph increased from 88,658 to 88,786 gzip bytes. Total separate JS including the new optional entry increased from 93,312 to 94,081. Runtime remained 8,977 and full CSS remained 21,740. Verify ESM, CJS and the independent field helpers with the packed consumer. The new entry is not in the published 1.13.0 archive.

## Feature imports

Use /runtime for setup, /layout for navigation, /forms for Adaptive Form, /form-tools for field helpers and /table for AtlasTable. Import the last two UI features in their lazy route or component. Keep the root entry for compatibility. Avoid mixing shell.css with core.css or the full stylesheet.

1.14.0 measurements in gzip bytes against 3a8d5c5. Root static JS went from 88,658 to 77,874 in one stream and 91,199 to 82,191 across files. All JS went from 93,312 to 84,844. Runtime went from 8,977 to 8,563. Full CSS went from 21,740 to 21,585. The shell uses 16,279 and the separate table uses 2,892. Shared dependencies including @mdi/js and jalaali-js are resolved by the host. Measure host routes separately.

Run bun run validate before packing. It checks declarations, consumer builds and entry budgets. A Git tag identifies source only. For a prerelease check, use npm pack --ignore-scripts from the validated build in an isolated consumer. For [2.0.0 on npm](https://www.npmjs.com/package/@amirjalili1374/ui-kit/v/2.0.0), install with bun add --exact @amirjalili1374/ui-kit@2.0.0 and verify the lock integrity against npm view @amirjalili1374/ui-kit@2.0.0 dist.integrity. Frontend Base uses this exact registry dependency with the development link disabled.

## Independent input, shared and loader entries

Use /inputs for MoneyInput and ShamsiDatePicker, /shared for page headers, filters, empty states, badges, confirmation, file previews and notifications, and /loading for the optional overlay. The root still exports these symbols for compatibility. The optional overlay imports only the SVG light player on demand. The existing CSS exports are unchanged.

Each entry has ESM, CommonJS and declaration exports. Run bun run validate and verify the packed consumer. The root compatibility fixture intentionally imports Loading. Both CSS variants must build without an EVAL diagnostic. The perf check also guards lazy loading and unrelated entries. For the 2.0.0 migration, review the changed default for custom animations with expressions in [COMMON.md](../components/COMMON.md).

### Loader regression check

The packed consumer player chunk went from 79.88 to 47.38 kB gzip against 1.15.0. This measures a lazy dependency separately from library JS. For visual checks use the same public/persian.json and SVG viewport (200 × 200). Compare the two players at integer frames 0 through 199 with goToAndStop(frame, true). Rasterize each SVG and compare its RGBA bytes. Check autoplay separately, then close and reopen. With reduced motion expect a still first frame and a visible status label.

## Packed consumer and CSS regression checks

Run `bun run build:lib`, `bun run perf:check` and `bun run test:consumer`. The two consumer builds cover full and modular CSS. Named imports verify the same root and standalone component identities without retaining every export through dynamic property access. Bun checks optional identities in the installed archive. In a served fixture open `/?verifyOptional` and check that `document.documentElement.dataset.optionalEntries` becomes `passed`. The ordinary page leaves chat, PDF and stepper checks on demand.

The fixture separates Vue and Vuetify. Each emitted JS file must stay at or below 500,000 minified bytes. The sum of gzip bytes in the static entry graph is capped at 300,000 for this fixture. Check the graph as well as individual files so splitting alone cannot mask startup growth. The EVAL diagnostic still fails the build.

Comparison against the local light-player baseline, before publication

| Metric | Before | After |
| --- | ---: | ---: |
| Full CSS, raw bytes | 121,620 | 114,525 |
| Full CSS, gzip bytes | 21,205 | 20,373 |
| Core CSS, gzip bytes | 17,993 | 17,196 |
| Shell CSS, gzip bytes | 15,684 | 14,902 |
| Table CSS, gzip bytes | 3,032 | 3,033 |
| Combined modular CSS, gzip bytes | 22,317 | 21,520 |
| Library JS including lazy code, gzip bytes | 87,713 | 87,713 |
| Fixture entry, minified kB | 1,107.50 | 241.45 |
| Largest fixture JS, minified kB | 1,107.50 | 423.63 |

The largest remaining JS file is the lazy spreadsheet dependency. The entry alone excludes shared chunks. The two static graphs measured 237,252 and 237,254 gzip bytes after splitting. The original single entry was 369.46 kB gzip in the Vite log. These fixture figures describe a compatibility test, not application startup.

## P1–P6 CSS follow-up

Rebuild the library before comparing the same local consumer against both archives. These measurements supersede the preceding local baseline.

| Artifact | Before | After |
| --- | ---: | ---: |
| Full CSS, raw bytes | 114,525 | 111,639 |
| Full CSS, gzip bytes | 20,373 | 20,148 |
| Core CSS, gzip bytes | 17,196 | 17,017 |
| Shell CSS, gzip bytes | 14,902 | 14,734 |
| PDF CSS, gzip bytes | 768 | 729 |
| Table CSS, gzip bytes | 3,033 | 3,033 |
| Combined modular CSS, gzip bytes | 21,520 | 21,302 |
| Library JS including lazy code, gzip bytes | 87,713 | 87,713 |

The complete stylesheet still emits the early 90% advisory. No size threshold or browser target was relaxed. Keep `bun run test:consumer` in the gate to catch regressions in optional styles after minification.
