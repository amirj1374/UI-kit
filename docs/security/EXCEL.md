# Excel export security (xlsx / SheetJS)

Status: **retain `xlsx@0.18.5` (write-only, guarded) — accepted risk**. Last reviewed: 2026-12-21
(final engineering audit; evidence below was measured, not assumed).

## Where spreadsheets are used

| Repository | Call site | Operation |
|---|---|---|
| UI Kit | `CustomDataTableV2.vue`, client export (`handleExportClientSide`) | **write** `.xlsx`: `utils.json_to_sheet`, `sheet_add_aoa`, `book_new`, `book_append_sheet`, `writeFile` |
| UI Kit | `CustomDataTableV2.vue`, server export (`handleExport`, prop `exportUrl`) | downloads a base64 `.xlsx` produced by the backend; no SheetJS involved |
| Frontend-Base | none (uses the DataTable; `src/shims/empty.ts` only stubs a Node built-in for browser bundles) | — |

There is **no CSV import or export** in either repository, and no code parses spreadsheet files.
`xlsx` is an `optionalDependency` and is lazy-loaded (`import('xlsx')`) only when the user exports.

## What the client export actually writes (measured on xlsx 0.18.5)

| Feature | In the file? |
|---|---|
| Values, Persian text, title (A1), print date (A2), header row 4, totals row | yes |
| RTL sheet (`<sheetView rightToLeft="1">`) | yes |
| Title merge, autofilter | yes |
| Money number format `#,##0;[Red]-#,##0` (`cell.z`) | yes |
| Cell styles `cell.s` (B Nazanin font, header fill, borders, zebra rows) | **no** — community SheetJS ignores them |
| Frozen header (`ws['!freeze']`) | **no** |

The styling code is kept (no behavior change for users, who never received those styles); a comment
in the export function records this.

## Formula injection

User text that looks like a formula (`=…`, `+…`, `-…`, `@…`, DDE payloads such as `+cmd|'/c calc'!A1`)
is written as a literal **string cell** (`t: "s"`); the worksheet XML contains no `<f>` element, so
Excel never evaluates it. Regression test: `tests/data-table-v2/excel-roundtrip.spec.ts`
("writes formula-like user text as literal strings, never as formulas"); its XML assertion was
checked to detect a real formula cell. CSV injection does not apply (no CSV export). If CSV export is
ever added it must prefix cells starting with `= + - @ \t \r` (OWASP CSV injection guidance) and get
its own test.

## Advisories and reachability

| Advisory | Affects | Code path | Reachable? |
|---|---|---|---|
| GHSA-4r6h-8v6p-xvw6 prototype pollution | `< 0.19.3` | parsing crafted files | no — UI Kit never parses |
| GHSA-5pgg-2g8v-p4x9 ReDoS | `< 0.20.2` | parsing | no |

Guard: `tests/quality/xlsx-write-only.spec.ts` fails if `src/` calls a parsing API
(`read`, `readFile`, `utils.sheet_to_*`). **Before adding spreadsheet import, resolve the dependency.**

## Alternatives evaluated (2026-12-21)

| | SheetJS 0.18.5 (current, npm) | SheetJS CE 0.20.3 (latest) | ExcelJS 4.4.0 (latest) |
|---|---|---|---|
| Source | npm registry | `cdn.sheetjs.com` tarball only (not on npm) | npm registry |
| Known advisories | 2 high, parser-only, unreachable | none known | **3** in its tree (high: `unzipper` Zip Slip; moderate: `uuid`, `glob`) |
| Visible to `bun audit` | yes | **no** (audit checked 0 packages for the tarball) | yes |
| Last release | 2022-03 | current | 2023-10 (no release since) |
| Write-only bundle (min / gzip) | 291 KB / 95 KB | 342 KB / 109 KB | 940 KB / 270 KB |
| Cell styles / frozen panes | no | no | yes |
| Migration | — | drop-in (same API) | rewrite of the export + visual re-verification |

Scale and precision (0.18.5, Node, 4 columns): 10,000 rows 110 ms / 1.9 MB; 100,000 rows 0.9 s /
20 MB. Money values pass through `Number()`: amounts above 2^53 (≈ 9×10^15 Rial) lose precision —
the same limit as `MoneyInput` and the rest of the client money pipeline.

## Decision

- **ExcelJS: rejected** — more unresolved advisories, unmaintained since 2023, 2.8× larger; its only
  gain (styles, frozen panes) is not worth a new dependency with worse exposure.
- **SheetJS 0.20.3: not adopted without approval** — it fixes only advisories that are unreachable
  here, and it would move the dependency to an external CDN URL that `bun audit` cannot see, so future
  advisories would go unnoticed. Adopt it only via an internal registry mirror of the tarball (pinned
  integrity) plus a manual advisory check on each SheetJS release.
- **Keep 0.18.5** with the write-only guard and the formula-injection test. Re-evaluate if spreadsheet
  import, styled reports or amounts beyond 2^53 become requirements.
