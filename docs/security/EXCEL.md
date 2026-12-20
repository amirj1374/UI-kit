# Excel export security (xlsx / SheetJS)

Status: **accepted risk with guard**. Last reviewed: 2026-12-21.

## Current behavior

- Only `CustomDataTableV2` uses Excel, for **client-side export** of the rows it already has
  (`src/components/shared/data-table-v2/CustomDataTableV2.vue`, the client export function).
- It **writes** workbooks only: `utils.json_to_sheet`, `utils.sheet_add_aoa`, `utils.book_new`,
  `utils.book_append_sheet`, `writeFile`. No code reads or parses spreadsheet files.
- `xlsx` is an `optionalDependency` (`^0.18.5`) and is **lazy-loaded** (`import('xlsx')`) only when
  the user exports. If it is missing, the table shows a clear error and downloads nothing.
- Server-side export (`exportFileName` + backend download) does not use `xlsx`.

## Advisories

`bun audit` reports two high-severity advisories for `xlsx@0.18.5`, the last version published to
the npm registry:

| Advisory | Affects | Code path |
|---|---|---|
| GHSA-4r6h-8v6p-xvw6 prototype pollution | `< 0.19.3` | parsing (`read`/`readFile`) of crafted files |
| GHSA-5pgg-2g8v-p4x9 ReDoS | `< 0.20.2` | parsing |

**Reachability:** both are in the parser. UI Kit never parses spreadsheets, so neither is reachable
through UI Kit today. This is an analysis of the current code, not a guarantee for future code.

## Guard

`tests/quality/xlsx-write-only.spec.ts` fails if any `src/` file calls a SheetJS parsing API
(`XLSX.read`, `XLSX.readFile`, `utils.sheet_to_*`). **Before adding spreadsheet import, resolve the
dependency first (see options).**

## Tests

- `tests/data-table-v2/excel-roundtrip.spec.ts`: generates a real workbook with the real library,
  reads it back (trusted test data), and checks sheet name, RTL view, title/merge, Persian headers,
  numeric money cells (including `0`), totals row and yes/no labels.
- `tests/data-table-v2/client-export.spec.ts`: row mapping and file name (mocked library).
- `tests/data-table-v2/missing-xlsx.spec.ts`: optional-dependency error path.

## Options (decision pending — needs approval)

| Option | Fixes advisories | Notes |
|---|---|---|
| A. Keep `xlsx@0.18.5` + guard (current) | No (unreachable) | No change for consumers. `bun audit` keeps reporting it. |
| B. SheetJS CE `0.20.3` from `https://cdn.sheetjs.com` tarball | Yes | Same API and license (Apache-2.0). SheetJS no longer publishes to npm, so the dependency comes from an external CDN URL: requires an organizational supply-chain/proxy decision; lockfile pins the integrity hash. |
| C. Replace with `exceljs` (MIT) | Yes | Different API → rewrite of the export and its styling; larger bundle; needs visual re-verification of reports. |

Recommendation: **B** if fetching from `cdn.sheetjs.com` (or mirroring that tarball into the internal
registry) is acceptable; otherwise stay on **A** while export-only. Not changed without approval because
it changes where a dependency is downloaded from.
