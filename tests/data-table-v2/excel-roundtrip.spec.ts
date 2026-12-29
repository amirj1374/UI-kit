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

  // Formula injection: user-controlled text that looks like a formula (= + - @, DDE payloads)
  // must reach the file as a literal text cell, never as a formula Excel would evaluate.
  // There is no CSV export in either repository; this guards the only spreadsheet export.
  it('writes formula-like user text as literal strings, never as formulas', async () => {
    const XLSX = await import('xlsx');
    captured.bytes = undefined as unknown as Uint8Array;
    const payloads = ['=HYPERLINK("http://example.invalid","x")', "+cmd|'/c calc'!A1", '-2+3', '@SUM(1,1)', '=1+1'];
    const { wrapper } = await mountDataTable({
      props: {
        enableExport: true,
        items: payloads.map((note, id) => ({ id, note })),
        headers: [{ title: 'یادداشت', key: 'note' }]
      }
    });
    await findActionButton(wrapper, 'گزارش کلی')!.trigger('click');
    await flushTable();
    await vi.waitFor(() => expect(captured.bytes).toBeDefined());

    const sheet = XLSX.read(captured.bytes, { type: 'array', cellFormula: true }).Sheets.Report;
    const cells = payloads.map((_, i) => sheet[`A${5 + i}`]);
    expect(cells.map((cell) => cell.v)).toEqual(payloads);
    for (const cell of cells) {
      expect(cell.t).toBe('s');
      expect(cell.f).toBeUndefined();
    }

    // The raw worksheet XML must contain no formula element at all.
    const { CFB } = await vi.importActual<typeof import('xlsx')>('xlsx');
    // `write({ type: 'array' })` yields an ArrayBuffer; CFB.read needs a byte view.
    const zip = CFB.read(new Uint8Array(captured.bytes), { type: 'buffer' });
    const sheetIndex = zip.FullPaths.findIndex((path: string) => path.endsWith('xl/worksheets/sheet1.xml'));
    const sheetXml = new TextDecoder().decode(zip.FileIndex[sheetIndex].content as Uint8Array);
    expect(sheetXml).not.toMatch(/<f[\s>]/);
  });
});
