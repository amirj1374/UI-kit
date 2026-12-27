# Navigation and Adaptive Form release plan

UI Kit 1.11.0 was published on 2026-12-27 with the navigation and Adaptive Form exports used by Frontend-Base. The application pins 1.11.0 in its manifest and lockfile; local development may still use the linked dist.

## Release compatibility

The 1.11.0 candidate was compared against 1.10.42, including exports, declarations, CSS and assets. MoneyInput retains legacy display-string rules and provides opt-in numeric rules. Older Customizer preferences remain supported, and deprecated compatibility exports remain available.

## Validation sequence

In UI Kit, run `bun install --frozen-lockfile` and `bun run validate`. The latter runs `bun run lint:check`, `bun run format:check`, `bun run typecheck`, `bun run test:coverage`, `bun run build:lib` and `bun run test:consumer`.

In Frontend-Base, test the candidate locally with `bun run uikit:verify` and `bun run test`, then exercise the browser checklist. Verify the packed candidate in a disposable consumer checkout before publication. After publishing an approved version, update Frontend-Base's exact dependency and `bun.lock` together. In a clean registry-mode checkout, run:

```sh
bun install --frozen-lockfile
bun run validate
bun run build:live
bun run verify:release live
```

## Rollback

Keep the previous deployable Frontend-Base artifact and its matching configuration. If promotion fails, redeploy that artifact. Revert the candidate pin and lockfile together with the consumer changes that require the new exports, or restore the last verified compatible consumer/package pair. Rebuild and smoke-test before promoting again. Keep the published release available for reproducibility and address package defects in a new version.
