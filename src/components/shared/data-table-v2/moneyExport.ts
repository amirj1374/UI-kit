/**
 * Money values for the client-side Excel export.
 *
 * Contract (unchanged for every amount a JavaScript number represents exactly): values are written
 * as numeric cells and totals are summed as numbers. Integer amounts beyond Number.MAX_SAFE_INTEGER
 * (≈ 9×10^15) arrive as strings or bigint when the API preserves them; `Number()` would silently
 * change their digits, so they are kept as exact digit text and totals are summed with BigInt.
 * See docs/architecture/MONEY_PRECISION.md.
 */
export type ExportAmount = number | string;

const INTEGER_TEXT = /^-?\d+$/;

export function toExportAmount(value: unknown): ExportAmount {
  if (typeof value === 'bigint') return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
  if (typeof value === 'string' && INTEGER_TEXT.test(value.trim())) {
    const text = value.trim();
    const amount = Number(text);
    return Number.isSafeInteger(amount) ? amount : text.replace(/^(-?)0+(?=\d)/, '$1');
  }
  // Legacy behavior for everything else (numbers, decimals, empty, unparsable → 0).
  const amount = Number(value);
  return !isNaN(amount) ? amount : 0;
}

/** Sums a column. Integer-only columns use BigInt so a large total keeps every digit. */
export function sumExportAmounts(amounts: ExportAmount[]): ExportAmount {
  if (amounts.every((amount) => typeof amount === 'string' || Number.isInteger(amount))) {
    const total = amounts.reduce<bigint>((sum, amount) => sum + BigInt(amount), 0n);
    return Number.isSafeInteger(Number(total)) ? Number(total) : total.toString();
  }
  return amounts.reduce<number>((sum, amount) => sum + Number(amount), 0);
}
