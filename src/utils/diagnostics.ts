/**
 * The UI Kit's single sink for intentional developer diagnostics (never user-facing text —
 * user-facing messages go through `ui.t()`).
 *
 * Arguments are forwarded unchanged to `console.error` / `console.warn`, so output is the same
 * as the direct calls this replaces. Like every console call in the library, they are removed
 * from the published build (`vite.config.ts`, library `dropConsole`) and only appear in
 * development and tests. Centralising them keeps `no-console` enforceable everywhere else.
 */
export function reportError(...details: unknown[]): void {
  // eslint-disable-next-line no-console -- the library's one intentional error sink
  console.error(...details);
}

/** Opt-in informational logging only (e.g. a consumer-enabled `enableLogging` option). */
export function reportInfo(...details: unknown[]): void {
  // eslint-disable-next-line no-console -- opt-in informational logging requested by the consumer
  console.log(...details);
}

export function reportWarning(...details: unknown[]): void {
  // eslint-disable-next-line no-console -- the library's one intentional warning sink
  console.warn(...details);
}
