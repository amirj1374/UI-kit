# Money values and numeric precision

Status: contracts documented and non-breaking fixes applied (2026-12-21). A full move to exact
(string/decimal) money values is **proposed, not implemented** — it changes public contracts.

## The limit

A JavaScript `number` is a 64-bit float. Integers are exact only up to `Number.MAX_SAFE_INTEGER`
= 9,007,199,254,740,991 (≈ 9×10^15). Beyond that, `Number("9007199254740993")` is
`9007199254740992`: digits change **silently**. Decimal fractions (`0.1 + 0.2`) are also inexact.
In Rial, 9×10^15 is very large for a single amount but reachable by aggregated totals.

## Current value contracts

| Component / API | Input | Output / storage | Behavior beyond 2^53 |
|---|---|---|---|
| `MoneyInput` (`modelValue`) | `number` (prop type `Number`) | emits `number`, or `emptyValue` when cleared | **Refuses** the keystroke/paste (previous amount kept) — fixed 2026-12-21; before: emitted a rounded number |
| `MoneyInput` `numeric-rules` | — | rule receives `number \| null` | n/a (input is guarded); legacy `rules` receives display text |
| `VPriceTextField` | `string \| number` | emits the digit **string** | exact (string end to end) |
| DataTable money cell display (`formatNumberWithCommas`) | `number`, `string`, `bigint` | grouped text | exact for integer strings and `bigint` — fixed; safe values unchanged |
| DataTable client Excel export | row value | numeric cell; total row | exact text cell + exact BigInt total — fixed; safe values unchanged (`moneyExport.ts`) |
| DataTable create/edit forms | uses `MoneyInput` | `number` | guarded by `MoneyInput` |
| DataTable filters (`DataTableFilterFields`) | `MoneyInput` (`emptyValue: null`) | `number \| null` query param | guarded by `MoneyInput` |
| HTTP / JSON | `axios` parses JSON with `JSON.parse` | `number` | **lost before the UI sees it** if the backend sends a JSON number |

The last row is the main constraint: if a backend serializes a large amount as a JSON number,
precision is already lost inside `JSON.parse`; no UI component can recover it.

## Non-breaking fixes applied (with tests)

- `MoneyInput` refuses input beyond the safe range instead of emitting a different amount
  (`tests/components/MoneyInputRules.spec.ts`).
- `formatNumberWithCommas` formats integer strings and `bigint` beyond the safe range from their
  exact digits; output for every safe value is unchanged (`tests/data-table-v2/money-precision.spec.ts`,
  `src/utils/number-formatter.spec.ts`).
- Client Excel export keeps large integer amounts as exact text cells and sums integer columns with
  `BigInt`; safe amounts are still numeric cells with the `#,##0` format
  (`tests/data-table-v2/money-precision.spec.ts`).

## Proposed safe solution (needs approval — changes contracts)

1. **Backend contract first:** serialize money as a decimal **string** in JSON (e.g. `"12345678901234567890"`),
   never as a JSON number. Without this, frontend changes cannot help.
2. **Opt-in exact mode in `MoneyInput`:** e.g. `valueType="string"` emitting the digit string
   (default stays `number`, so existing forms are unaffected). Validation rules would then receive a
   string or `bigint`; provide shared min/max helpers that compare with `BigInt`.
3. **DataTable:** already displays and exports exact strings; totals in the UI (if added) must use `BigInt`.
4. **Decimals:** if fractional amounts are ever needed, use a decimal library at the boundary rather
   than floats; do not introduce one before there is a requirement.

Risks: switching the default emitted type from `number` to `string` would break arithmetic in every
consumer (`a + b` concatenates strings) — which is why it must stay opt-in and be migrated per form.
