import { sumExportAmounts, toExportAmount, type ExportAmount } from './moneyExport';
import type { Header, TableItem } from '@/types/componentTypes/DataTableTypes';
import type { useUiKit } from '../../../platform/uiKit';

export function writeWorkbook(
  XLSX: typeof import('xlsx'),
  sourceItems: TableItem[],
  columns: Header[],
  title: string,
  ui: ReturnType<typeof useUiKit>,
  readField: (value: unknown, key: string) => unknown
) {
  const headers = columns.filter((h: Header) => h.key && h.title);

  const now = new Date();

  const exportDate = now.toLocaleDateString('fa-IR') + ' ' + now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

  const moneyAmounts: Record<string, ExportAmount[]> = {};

  const rows = sourceItems.map((item: TableItem) => {
    const row: Record<string, unknown> = {};

    headers.forEach((h) => {
      let value = h.nestedKey ? readField(item[h.key], h.nestedKey) : item[h.key];

      if (h.type === 'money') {
        const amount = toExportAmount(value);
        (moneyAmounts[h.title] ??= []).push(amount);
        value = amount;
      }

      if (typeof value === 'boolean') value = value ? ui.t('yes') : ui.t('no');

      row[h.title] = value ?? '';
    });

    return row;
  });

  const totalRow: Record<string, unknown> = {};

  headers.forEach((h, i) => {
    if (h.type === 'money') totalRow[h.title] = sumExportAmounts(moneyAmounts[h.title] ?? []);
    else if (i === 0) totalRow[h.title] = ui.t('total');
    else totalRow[h.title] = '';
  });

  rows.push(totalRow);

  // Preserve the worksheet offset supported by the installed SheetJS runtime.
  const sheetOptions: import('xlsx').JSON2SheetOpts & { origin: string } = { origin: 'A4' };
  const ws = XLSX.utils.json_to_sheet(rows, sheetOptions);

  const range = XLSX.utils.decode_range(ws['!ref']!);

  // NOTE: community SheetJS writes values, RTL, merges, autofilter and number formats (`cell.z`)
  // but silently ignores `!freeze` and cell styles (`cell.s`: fonts, fills, borders) — those
  // need a styling-capable writer. Kept to avoid behavior churn; see docs/security/EXCEL.md.
  ws['!freeze'] = { xSplit: 0, ySplit: 3 };

  ws['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 3, c: 0 },
      e: range.e
    })
  };

  ws['!cols'] = headers.map((h) => {
    let max = h.title.length;

    rows.forEach((r) => {
      const len = String(r[h.title] ?? '').length;
      if (len > max) max = len;
    });

    return { wch: max + 4 };
  });

  XLSX.utils.sheet_add_aoa(ws, [[title], [`${ui.t('printDate')}: ${exportDate}`], []], { origin: 'A1' });

  ws['!merges'] = [
    {
      s: { r: 0, c: 0 },
      e: { r: 0, c: headers.length - 1 }
    }
  ];

  ws['A1'].s = {
    font: { bold: true, sz: 16, name: 'B Nazanin' },
    alignment: { horizontal: 'center', vertical: 'center' }
  };

  ws['A2'].s = {
    font: { name: 'B Nazanin', sz: 12 },
    alignment: { horizontal: 'left' }
  };

  const headerStyle = {
    font: { bold: true, name: 'B Nazanin' },
    alignment: { horizontal: 'center', vertical: 'center' },
    fill: { fgColor: { rgb: 'D9D9D9' } },
    border: {
      top: { style: 'thin' },
      bottom: { style: 'thin' },
      left: { style: 'thin' },
      right: { style: 'thin' }
    }
  };

  const zebraFill = { fgColor: { rgb: 'F7F7F7' } };

  headers.forEach((h, c) => {
    const headerCell = XLSX.utils.encode_cell({ r: 3, c });

    if (ws[headerCell]) ws[headerCell].s = headerStyle;

    for (let r = 4; r <= rows.length + 3; r++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];

      if (!cell) continue;

      const isTotalRow = r === rows.length + 3;
      const zebra = r % 2 === 0;

      cell.s = {
        font: { name: 'B Nazanin' },
        alignment: {
          horizontal: h.type === 'money' ? 'center' : 'right',
          vertical: 'center'
        },
        border: {
          top: { style: 'thin' },
          bottom: { style: 'thin' },
          left: { style: 'thin' },
          right: { style: 'thin' }
        },
        fill: zebra && !isTotalRow ? zebraFill : undefined
      };

      if (h.type === 'money' && typeof cell.v === 'number') {
        cell.z = '#,##0;[Red]-#,##0';
      }

      if (isTotalRow) {
        cell.s.font = { bold: true, name: 'B Nazanin' };
        cell.s.fill = { fgColor: { rgb: 'EFEFEF' } };
      }
    }
  });

  const wb = XLSX.utils.book_new();

  wb.Workbook = {
    Views: [{ RTL: true }]
  };

  XLSX.utils.book_append_sheet(wb, ws, 'Report');

  const dateForFile = now.toLocaleDateString('fa-IR').replaceAll('/', '-');

  const fileName = `${title}_${dateForFile}.xlsx`;

  XLSX.writeFile(wb, fileName);
}
