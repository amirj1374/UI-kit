# Build, verification and release

## Commands

| Purpose | Command |
|---|---|
| Install (reproducible) | `bun install --frozen-lockfile` |
| Lint / format / typecheck | `bun run lint:check`, `bun run format:check` (`src/`), `bun run typecheck` |
| Tests / coverage | `bun run test`, `bun run test:coverage` |
| Library build | `bun run build:lib` = typecheck → `BUILD_LIB=true vite build` → `build:types` |
| Packed consumer check | `bun run test:consumer` (after `build:lib`) |
| Everything (also `prepublishOnly`, CI) | `bun run validate` = lint → format check → typecheck → coverage → `build:lib` → `test:consumer` |
| Watch build for a linked consumer | `bun run dev:link` (Frontend-Base: `docs/development/UI_KIT_LOCAL_LINK.md`) |

## What the library build does

- Entry `src/index.ts` → `dist/ui-kit.es.js` and `dist/ui-kit.cjs`; one `dist/style.css`.
- Externals (provided by the consumer): `vue`, `vue-router`, `pinia`, `vuetify/*`, `axios`,
  `@vueuse/core`, `@tabler/icons-vue`, `xlsx`, `vue3-lottie`, `vue3-perfect-scrollbar`, `markdown-it`,
  `highlight.js/*`, `vue3-persian-datetime-picker`, `@dsb-norge/vue-keycloak-js`.
- Heavy optional runtimes are imported lazily: `xlsx` (Excel export), `vue3-lottie` (`Loading`).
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
