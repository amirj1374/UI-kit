import { describe, expect, it, vi } from 'vitest';
import { sumExportAmounts, toExportAmount } from '@/components/shared/data-table-v2/moneyExport';
import { formatNumberWithCommas } from '@/utils/number-formatter';
import { findActionButton, flushTable, mountDataTable } from './harness';

// Amounts beyond Number.MAX_SAFE_INTEGER (9,007,199,254,740,991) must never be shown or exported
// with changed digits. Amounts a JavaScript number represents exactly keep the legacy behavior.
const BIG = '12345678901234567890';
const BIG_GROUPED = '12,345,678,901,234,567,890';

const captured = vi.hoisted(() => ({ bytes: undefined as unknown as ArrayBuffer }));
vi.mock('xlsx', async (importOriginal) => {
  const real = await importOriginal<typeof import('xlsx')>();
  const writeFile = (workbook: import('xlsx').WorkBook) => {
    captured.bytes = real.write(workbook, { type: 'array', bookType: 'xlsx' });
  };
  return { ...real, writeFile, default: { ...real, writeFile } };
});

describe('money display formatting', () => {
  it('formats integer strings and bigint beyond the safe range from their exact digits', () => {
    expect(formatNumberWithCommas(BIG)).toBe(BIG_GROUPED);
    expect(formatNumberWithCommas(`-${BIG}`)).toBe(`-${BIG_GROUPED}`);
    expect(formatNumberWithCommas(BigInt(BIG))).toBe(BIG_GROUPED);
    expect(formatNumberWithCommas('9007199254740993')).toBe('9,007,199,254,740,993');
  });

  it('keeps the legacy output for safe amounts', () => {
    expect(formatNumberWithCommas(1234567)).toBe('1,234,567');
    expect(formatNumberWithCommas('1234567')).toBe('1,234,567');
    expect(formatNumberWithCommas(String(Number.MAX_SAFE_INTEGER))).toBe('9,007,199,254,740,991');
    expect(formatNumberWithCommas(0)).toBe('0');
    expect(formatNumberWithCommas('abc')).toBe('');
  });
});

describe('money export conversion', () => {
  it('keeps safe amounts as numbers (legacy) and large integers as exact text', () => {
    expect(toExportAmount(1250000)).toBe(1250000);
    expect(toExportAmount('1250000')).toBe(1250000);
    expect(toExportAmount('12.5')).toBe(12.5);
    expect(toExportAmount(null)).toBe(0);
    expect(toExportAmount('abc')).toBe(0);
    expect(toExportAmount(BIG)).toBe(BIG);
    expect(toExportAmount(`00${BIG}`)).toBe(BIG);
    expect(toExportAmount(BigInt(BIG))).toBe(BIG);
    expect(toExportAmount(10n)).toBe(10);
  });

  it('sums integer columns exactly and keeps float sums for decimal columns', () => {
    expect(sumExportAmounts([1, 2, 3])).toBe(6);
    expect(sumExportAmounts([BIG, 10])).toBe('12345678901234567900');
    expect(sumExportAmounts([String(Number.MAX_SAFE_INTEGER), 2])).toBe('9007199254740993');
    expect(sumExportAmounts([0.1, 0.2])).toBe(0.1 + 0.2);
    expect(sumExportAmounts([])).toBe(0);
  });

  it('writes exact large amounts and totals into the workbook', async () => {
    const XLSX = await import('xlsx');
    const { wrapper } = await mountDataTable({
      props: {
        enableExport: true,
        items: [
          { id: 1, name: 'A', amount: BIG },
          { id: 2, name: 'B', amount: 10 }
        ],
        headers: [
          { title: 'نام', key: 'name' },
          { title: 'مبلغ', key: 'amount', type: 'money' }
        ]
      }
    });
    await findActionButton(wrapper, 'گزارش کلی')!.trigger('click');
    await flushTable();
    await vi.waitFor(() => expect(captured.bytes).toBeDefined());

    const sheet = XLSX.read(captured.bytes, { type: 'array' }).Sheets.Report;
    expect(sheet.B5).toMatchObject({ t: 's', v: BIG });
    expect(sheet.B6).toMatchObject({ t: 'n', v: 10 });
    expect(sheet.B7).toMatchObject({ t: 's', v: '12345678901234567900' });
  });
});
