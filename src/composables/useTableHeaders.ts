import type { VNodeChild } from 'vue';
import { computed } from 'vue';

export interface TableHeader<TRow extends object = Record<string, unknown>> {
  title?: string;
  key?: string;
  sortable?: boolean;
  editable?: boolean;
  width?: number | string;
  minWidth?: number | string;
  maxWidth?: number | string;
  align?: 'start' | 'center' | 'end';
  fixed?: boolean | 'left' | 'right';
  resizable?: boolean;
  filterable?: boolean;
  filterOptions?: Array<{ text: string; value: unknown }>;
  filterMultiple?: boolean;
  filterMethod?: (value: unknown, row: TRow, column: TableHeader<TRow>) => boolean;
  sortMethod?: (a: TRow, b: TRow) => number;
  sortBy?: string | ((row: TRow) => unknown) | (string | ((row: TRow) => unknown))[];
  sortOrders?: ('ascending' | 'descending')[];
  formatter?: (row: TRow, column: TableHeader<TRow>, cellValue: unknown, index: number) => VNodeChild;
  className?: string | ((data: { row: TRow; rowIndex: number; column: TableHeader<TRow>; columnIndex: number }) => string);
  headerClassName?: string | ((data: { row: TRow; rowIndex: number; column: TableHeader<TRow>; columnIndex: number }) => string);
  showOverflowTooltip?: boolean | { [key: string]: unknown };
  renderHeader?: (data: { column: TableHeader<TRow>; $index: number }) => VNodeChild;
  render?: (data: { row: TRow; column: TableHeader<TRow>; $index: number }) => VNodeChild;
  children?: TableHeader<TRow>[];
  type?: 'selection' | 'index' | 'expand';
  index?: number | ((index: number) => number);
  selectable?: (row: TRow, index: number) => boolean;
  reserveSelection?: boolean;
  filters?: { text: string; value: unknown }[];
  filterPlacement?: string;
  filteredValue?: unknown[];
  columnKey?: string;
  [key: string]: unknown;
}

export interface HeaderOptions {
  selectable?: boolean;
  hasActions?: boolean;
  actionsWidth?: number | string;
  showSelection?: boolean;
  showIndex?: boolean;
  indexLabel?: string;
  indexMethod?: (index: number) => number;
}

export function useTableHeaders<TRow extends object = Record<string, unknown>>(headers: TableHeader<TRow>[], options: HeaderOptions = {}) {
  const {
    selectable = false,
    hasActions = false,
    actionsWidth = '200px',
    showSelection = true,
    showIndex = false,
    indexLabel = '#',
    indexMethod
  } = options;

  // Add selection column if needed
  const withSelection = computed<TableHeader<TRow>[]>(() => {
    if (!selectable || !showSelection) return headers;

    return [
      {
        type: 'selection',
        width: '50px',
        align: 'center',
        fixed: 'left',
        selectable: () => true
      },
      ...headers
    ];
  });

  // Add index column if needed
  const withIndex = computed<TableHeader<TRow>[]>(() => {
    if (!showIndex) return withSelection.value;

    return [
      {
        type: 'index',
        label: indexLabel,
        width: '60px',
        align: 'center',
        fixed: 'left',
        index: indexMethod || ((index: number) => index + 1)
      },
      ...withSelection.value
    ];
  });

  // Add actions column if needed
  const withActions = computed<TableHeader<TRow>[]>(() => {
    if (!hasActions) return withIndex.value;

    return [
      ...withIndex.value,
      {
        label: 'Actions',
        key: 'actions',
        width: actionsWidth,
        fixed: 'right',
        align: 'center',
        render: () => {
          // This will be handled by the parent component
          return null;
        }
      }
    ];
  });

  // Final headers with all transformations applied
  const processedHeaders = computed<TableHeader<TRow>[]>(() => {
    return withActions.value.map((header) => ({
      sortable: false,
      resizable: true,
      minWidth: 80,
      align: 'start',
      showOverflowTooltip: true,
      ...header,
      // Ensure width is always a string with px if it's a number
      width: typeof header.width === 'number' ? `${header.width}px` : header.width
    }));
  });

  // Get column by key
  const getColumnByKey = (key: string): TableHeader<TRow> | undefined => {
    return processedHeaders.value.find((header) => header.key === key);
  };

  // Get column index by key
  const getColumnIndex = (key: string): number => {
    return processedHeaders.value.findIndex((header) => header.key === key);
  };

  // Get visible columns
  const visibleColumns = computed(() => {
    return processedHeaders.value.filter((header) => header.hidden !== true);
  });

  // Get fixed columns
  const fixedColumns = computed(() => {
    return processedHeaders.value.filter((header) => header.fixed === true || header.fixed === 'left' || header.fixed === 'right');
  });

  // Get left fixed columns
  const leftFixedColumns = computed(() => {
    return processedHeaders.value.filter((header) => header.fixed === 'left');
  });

  // Get right fixed columns
  const rightFixedColumns = computed(() => {
    return processedHeaders.value.filter((header) => header.fixed === 'right');
  });

  // Get scrollable columns (not fixed)
  const scrollableColumns = computed(() => {
    return processedHeaders.value.filter((header) => !header.fixed);
  });

  return {
    headers: processedHeaders,
    visibleColumns,
    fixedColumns,
    leftFixedColumns,
    rightFixedColumns,
    scrollableColumns,
    getColumnByKey,
    getColumnIndex
  };
}
