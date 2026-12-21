# ADR 0002 — Lint and format toolchain (UI Kit and Frontend-Base)

Status: **Accepted** (toolchain) · **Proposed — blocked** (shared ESLint rule block, see below).
Date: 2026-12-21. Applies to both repositories; keep them aligned.

## Decision

Keep **ESLint 10 (flat config) + typescript-eslint 8 + eslint-plugin-vue 10 + Prettier 3**, run
through Bun. Do not adopt Oxlint or Biome now. Do not enable type-aware typescript-eslint rules by
default yet.

## Evidence (measured 2026-12-21, Windows, warm cache)

| Tool | Frontend-Base | UI Kit | Vue templates | Notes |
|---|---|---|---|---|
| ESLint (current config) | 4.3 s | 4.7 s | yes (`eslint-plugin-vue`) | the only option with Vue template rules |
| ESLint + type-aware rules (probe) | 8.9 s | 26.9 s | yes | found 0 confirmed defects (below) |
| Oxlint 1.98 (`bunx`) | 2.6 s | 1.2 s | no (script blocks only) | 4 / 18 findings, mostly duplicates of ESLint |
| Biome 2.6 (`bunx`) | 4.0 s | 3.7 s | partial | fails to parse `src/assets/scss/components/_approval-sections.scss`; would replace Prettier output in every file |

- **Type-aware probe** (`no-floating-promises`, `no-misused-promises`, `await-thenable`,
  `switch-exhaustiveness-check`, `no-base-to-string`, `restrict-template-expressions`): 11 findings in
  Frontend-Base, 24 in UI Kit (excluding the stylistic `no-unnecessary-type-assertion`). Every floating
  promise was checked: the callees (`fetchData`, `loadPdf`, the access store's `load`) catch their own
  errors by design; the switches have `default` branches. Cost 2–6× lint time for no defect found.
  Revisit `no-floating-promises` when new async code lands; UI Kit `tests/` would first need a
  tsconfig that includes them (the probe could not parse 36 spec files).
- **Oxlint/Biome** would add a second linter (and a second config) without Vue template coverage;
  the speed gain is ~2–3 s per run. Not worth the duplication.

## Hygiene applied (no configuration change needed)

- Frontend-Base imported `globals` without declaring it and it was absent from `bun.lock`: a clean
  `bun install --frozen-lockfile` (as in CI) crashed ESLint. Declared `globals ^17.13.0` (same as UI Kit).
- Removed the unused `@vue/eslint-config-prettier` from both (never imported; the active presets contain
  no formatting rules, so ESLint and Prettier do not conflict).
- Prettier applied once to `src/` in both repos as a formatting-only commit (build output proven
  equivalent; see the commit message), listed in `.git-blame-ignore-revs`; `format:check` added to
  `validate` and CI in both repos.
- UI Kit: 27 dead imports/locals removed in source (lint warnings 586 → 531).

## Blocked change — shared ESLint rule block

### Why it is needed

1. `no-console` severity depends on `NODE_ENV`. Measured: **UI Kit lint fails with 48 errors when
   `NODE_ENV=production`** (e.g. a publish pipeline), but passes locally — the same commit gives
   different results.
2. UI Kit lacks Frontend-Base's override that disables the core `no-unused-vars` for TS/Vue files, so
   type-only names and TS signatures are double-reported (171 warnings, mostly false positives).

### Why it is not applied

The ECC plugin hook `config-protection` (PreToolUse on Edit/Write) blocks modification of existing
linter/formatter configs (`eslint.config.*`, `.prettierrc*`, `.prettierignore`, `biome.json`, Oxlint
config, …). Purpose: stop an agent from weakening lint rules to make checks pass instead of fixing code.
It only allows first-time creation of a config. The hook was not bypassed or modified. The change below
is therefore a **proposal for a human to apply** (or for an agent after the user explicitly authorizes
disabling that hook, e.g. `ECC_DISABLED_HOOKS=pre:config-protection` for one session).

### Exact proposed change (both `eslint.config.js` files)

Replace the final rules block(s) with:

```js
  {
    files: ['**/*.{js,ts,vue}'],
    rules: {
      // Reproducible in every environment; diagnostics via console.warn/error stay allowed.
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      'vue/multi-word-component-names': 'warn'
    }
  },
  {
    // TypeScript provides the semantic unused-variable rule; the core rule double-reports.
    files: ['**/*.{ts,vue}'],
    rules: { 'no-unused-vars': 'off' }
  }
```

(Frontend-Base additionally keeps its existing `src/components/sections/**/relatedInfo.vue` block.)

### Measured effect (temporary config passed with `-c`, not committed)

| | Current | Current, `NODE_ENV=production` | Proposed (any `NODE_ENV`) |
|---|---|---|---|
| UI Kit | 0 errors / 531 warnings | **48 errors** / 483 warnings | 0 errors / 328 warnings |
| Frontend-Base | 0 / 29 | 0 / 29 | 0 / 32 (3 now-unneeded `eslint-disable` comments to delete) |

Remaining UI Kit warnings after the proposal: 308 `no-explicit-any` (typed incrementally when code is
touched), 15 `no-console` (`console.log`/`debug` to remove), 5 unused names that are real signals (a dead
`tooltip` prop in `CustomAutocomplete`, public stub signatures in `useRouteGuard`/`useTableHeaders`).
