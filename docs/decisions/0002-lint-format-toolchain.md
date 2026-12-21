# ADR 0002 — Lint and format toolchain (UI Kit and Frontend-Base)

Status: **Accepted** (toolchain, approved 2026-12-21) · environment-dependent errors **resolved in
source** · shared ESLint rule block **awaiting manual approval** (patch ready, see below).
Date: 2026-12-21. Applies to both repositories; keep them aligned.

## Decision

Keep **ESLint 10 (flat config) + typescript-eslint 8 + eslint-plugin-vue 10 + Prettier 3**, run
through Bun. Do not adopt Oxlint or Biome. Do not enable type-aware typescript-eslint rules by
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
  tsconfig that includes them.
- **Oxlint/Biome** would add a second linter (and a second config) without Vue template coverage;
  the speed gain is ~2–3 s per run. Not worth the duplication.

## Hygiene applied (no configuration change needed)

- Frontend-Base imported `globals` without declaring it and it was absent from `bun.lock`: a clean
  `bun install --frozen-lockfile` (as in CI) crashed ESLint. Declared `globals ^17.13.0`.
- Removed the unused `@vue/eslint-config-prettier` from both.
- Prettier applied once to `src/` in both repos (formatting-only commit, build output proven
  equivalent), listed in `.git-blame-ignore-revs`; `format:check` in `validate` and CI;
  `.gitattributes` (`eol=lf`) so Windows checkouts pass the format check.

## Environment-dependent errors — resolved in source

`no-console` severity depends on `NODE_ENV` in both configs. UI Kit lint failed with **48 errors**
under `NODE_ENV=production` (e.g. a publish pipeline) while passing locally. Fixed without touching
the config:

- 15 unconditional `console.log` traces removed (the published build strips console calls anyway).
- Intentional diagnostics (`console.error`/`warn`, and the opt-in Keycloak `enableLogging` output)
  go through `src/utils/diagnostics.ts` — same arguments, same output; the only `eslint-disable`
  comments are in that sink, each with a reason.

Result: **0 errors in both repositories with and without `NODE_ENV=production`.**

## Shared ESLint rule block — awaiting manual approval

### Authorized workflow?

The ECC hook `config-protection` (PreToolUse on Edit/Write) blocks modifying existing lint/format
configs to stop agents weakening rules instead of fixing code. Its source
(`scripts/hooks/config-protection.js`) has **no approval, allowlist or override path** — only
first-time creation of a config is allowed, and the only off-switch is disabling the hook
(`ECC_DISABLED_HOOKS`), which is not authorized. Creating a second config to shadow the protected one
would circumvent the hook and was not done. So the change is delivered as a patch for a human to
review and apply.

### The patch

- Frontend-Base: `docs/decisions/patches/eslint-shared-rules.patch`
- UI Kit: `docs/decisions/patches/eslint-shared-rules.patch`

Both make `no-console` **`'error'` in every environment** (stricter than today's
`warn`-locally/`error`-in-production, and reproducible). UI Kit additionally gets Frontend-Base's
existing override that turns off the core `no-unused-vars` for TS/Vue files (typescript-eslint's
rule already covers them; the core rule double-reports type-only imports and signatures). No rule is
weakened.

Apply (in each repository): `git apply docs/decisions/patches/eslint-shared-rules.patch`, then
`bun run lint:check`. Both patches were verified with `git apply --check`.

### Measured effect (proposed config passed with `-c`, not committed)

| | Today (default / `NODE_ENV=production`) | With patch (any `NODE_ENV`) |
|---|---|---|
| Frontend-Base | 0 errors / 29 warnings | 0 errors / 29 warnings |
| UI Kit | 0 errors / 486 warnings | 0 errors / 313 warnings (−173 duplicate core `no-unused-vars`) |

Remaining UI Kit warnings: ~308 `no-explicit-any` (typed incrementally when code is touched) and a
few unused names that are real signals (public stub signatures in `useRouteGuard`/`useTableHeaders`).
