import { describe, expect, it, vi } from 'vitest';
import { findActionButton, flushTable, mountDataTable } from './harness';

// Real SheetJS round trip: the export builds a genuine .xlsx with the real library;
// only the browser download (`writeFile`) is replaced by an in-memory capture.
// Parsing here uses trusted test data only (the app itself never parses files).
const captured = vi.hoisted(() => ({ bytes: undefined as unknown as Uint8Array, fileName: '' }));

vi.mock('xlsx', async (importOriginal) => {
  const real = await importOriginal<typeof import('xlsx')>();
  const writeFile = (workbook: import('xlsx').WorkBook, fileName: string) => {
    captured.bytes = real.write(workbook, { type: 'array', bookType: 'xlsx' });
    captured.fileName = fileName;
  };
  return { ...real, writeFile, default: { ...real, writeFile } };
});

describe('CustomDataTableV2 Excel export (real workbook round trip)', () => {
  it('produces a valid RTL workbook with title, headers, values and money totals', async () => {
    const XLSX = await import('xlsx');
    const { wrapper } = await mountDataTable({
      props: {
        enableExport: true,
        exportFileName: 'گزارش وام',
        items: [
          { id: 1, name: 'علی', amount: 0, active: true },
          { id: 2, name: 'Beta', amount: 1250000, active: false }
        ],
        headers: [
          { title: 'نام', key: 'name' },
          { title: 'مبلغ', key: 'amount', type: 'money' },
          { title: 'فعال', key: 'active' }
        ]
      }
    });
    await findActionButton(wrapper, 'گزارش کلی')!.trigger('click');
    await flushTable();
    await vi.waitFor(() => expect(captured.bytes).toBeDefined());

    expect(captured.fileName).toMatch(/^گزارش وام_.+\.xlsx$/);
    const workbook = XLSX.read(captured.bytes, { type: 'array' });
    expect(workbook.SheetNames).toEqual(['Report']);
    expect(workbook.Workbook?.Views?.[0]?.RTL).toBe(true);

    const sheet = workbook.Sheets.Report;
    expect(sheet.A1.v).toBe('گزارش وام');
    expect(String(sheet.A2.v)).toContain('تاریخ چاپ');
    // Header row is row 4 (origin A4); data follows, then the totals row.
    const table = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { range: 3 });
    expect(table).toEqual([
      { نام: 'علی', مبلغ: 0, فعال: 'بله' },
      { نام: 'Beta', مبلغ: 1250000, فعال: 'خیر' },
      { نام: 'جمع کل', مبلغ: 1250000, فعال: '' }
    ]);
    expect(sheet.B5.t).toBe('n');
    expect(sheet['!merges']).toEqual([{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }]);
  });
});
