<script setup lang="ts">
import { reportError } from '@/utils/diagnostics';
/**
 * CustomDataTableV2.vue
 *
 * Refactored successor to CustomDataTable — same API surface with bug fixes.
 * Original CustomDataTable.vue is unchanged for backward compatibility.
 *
 * A feature-rich data table component with server-side pagination, filtering,
 * grouping, selection, CRUD actions, custom actions, downloads, and dialogs.
 *
 * Key features:
 * - Server-side pagination and infinite scroll
 * - Optional grouping with expand/collapse
 * - Row selection (single/multi) with external v-model
 * - Dynamic actions column with CRUD/routes/downloads/custom buttons
 * - Date conversion between Shamsi and Gregorian with optional timezone
 *
 * Accessibility:
 * - Adds ARIA attributes to group headers and busy regions
 * - Keyboard support for toggling groups and activating selection on rows
 */
import AppForm from '@/components/form/AppForm.vue';
import FormSection from '@/components/form/FormSection.vue';
import UiErrorState from '@/components/state/UiErrorState.vue';
import MoneyInput from '@/components/shared/MoneyInput.vue';
import ShamsiDatePicker from '@/components/shared/ShamsiDatePicker.vue';
import ToggleSwitch from '@/components/shared/ToggleSwitch.vue';
import { useTableSelection } from '@/composables/useTableSelection';
import apiService from '@/services/apiService';
import getAxiosInstance from '@/services/axiosInstance';
import { DateConverter } from '@/utils/date-convertor';
import { formatNumberWithCommas } from '@/utils/number-formatter';
import { defaultFilterAdapter } from '@/utils/defaultFilterAdapter';
import {
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCopy,
  IconSquareX,
  IconFileExport,
  IconSettings,
  IconX
} from '@tabler/icons-vue';
import { useDebounceFn } from '@vueuse/core';
import { type Component, type Ref } from 'vue';
import { computed, inject, isRef, onBeforeUnmount, onMounted, ref, shallowRef, unref, watch } from 'vue';
import { routerKey } from 'vue-router';
import { useUiKit } from '../../../platform/uiKit';
import type { UiMessageKey } from '../../../platform/types';
import DataTableFilterFields from './components/DataTableFilterFields.vue';
import { computeActionColumnWidth } from './computeActionColumnWidth';
import { sumExportAmounts, toExportAmount, type ExportAmount } from './moneyExport';
const initialized = ref(false);
const exportLoading = ref(false);

import type { ApiResponse, CustomAction, DataTableProps, Header, TableItem, FilterOperator } from '@/types/componentTypes/DataTableTypes';

type AutocompleteItemsSource = any[] | Ref<any[] | undefined> | ((context?: Record<string, any>) => any[] | undefined);

type EnhancedHeader = Header & {
  autocompleteItems?: AutocompleteItemsSource;
  autocompleteItemTitle?: string;
  autocompleteItemValue?: string;
  autocompleteReturnObject?: boolean;
  autocompleteMultiple?: boolean;
};

/**
 * Component props - using proper types from DataTableTypes
 */
interface Props extends Omit<DataTableProps, 'routes' | 'filters'> {
  routes?: Record<string, string> | ((item: TableItem) => Record<string, string>);
  enableGroupDelete?: boolean;
  filters?: Record<string, any>;
  /** Load next page when scrolling near the bottom (requires showPagination) */
  enableInfiniteScroll?: boolean;
  /** Shows a settings menu that lets the user toggle data columns. */
  settings?: boolean;
  /** Controlled list of visible data-column keys. Omit to keep all columns visible. */
  visibleColumns?: string[];
}

const props = withDefaults(defineProps<Props>(), {
  autoFetch: true,
  showPagination: true,
  showRefreshButton: false,
  globalFetch: false,
  selectable: false,
  multiSelect: false,
  selectedItems: () => [],
  items: () => [],
  uniqueKey: 'id',
  pageSize: 10,
  defaultExpanded: false,
  dateWithTimezone: false,
  bulkMode: false,
  enableTextTruncation: false, // Disabled by default to avoid layout issues
  maxTextLength: 50, // Maximum characters to show before truncating
  inlineFilter: false, // 👈 مقدار پیش‌فرض
  enableExport: false,
  exportUrl: '',
  exportFileName: '',
  enableInfiniteScroll: false,
  settings: false,
  mobileCardView: true,
  mobileCardFields: () => [],
  mobileCardFieldCount: 4
});

const emit = defineEmits<{
  (e: 'update:selectedItems', items: TableItem[]): void;
  (e: 'selection-change', items: TableItem[]): void;
  (e: 'update:visibleColumns', keys: string[]): void;
  (e: 'column-visibility-change', keys: string[]): void;
  (e: 'page-size-change', size: number): void;
  (e: 'form-submit', payload: unknown): void;
  (e: 'form-open'): void;
}>();

const externalCriteria = ref({});

const getFilters = (): Record<string, any> => ({ ...cleanFilterModel.value });

const setCriteria = (criteria: Record<string, any>) => {
  externalCriteria.value = { ...(criteria || {}) };
};

defineOptions({ name: 'CustomDataTableV2', inheritAttrs: false });

const items = ref<TableItem[]>([...props.items]);
const originalServerData = ref<TableItem[]>([]); // Store original server data
const loading = ref(false);
const error = ref<string | null>(null);
const dialog = ref(false);
const deleteDialog = ref(false);
const isEditing = ref(false);
const editedItem = ref<TableItem | null>(null);
const formModel = ref<Record<string, any>>({});
const itemToDelete = ref<TableItem | null>(null);
const snackbar = ref(false);
const snackbarMessage = ref('');
// vue-router is an optional peer: resolve it without the injection warning that
// useRouter() emits in router-less apps. Only route actions require it.
const router = inject(routerKey, null);
const ui = useUiKit();
const expandedMobileCards = ref(new Set<string | number>());
const itemsPerPage = ref(props.pageSize);
// Client mode counts the provided rows; a server fetch replaces it with page.totalElements.
const totalSize = ref(props.items?.length ?? 0);
const totalPages = ref(0);
const currentPage = ref(1);
const sortBy = ref<{ key: string; order: 'asc' | 'desc' } | null>(null);
const pageSizeOptions = [10, 25, 50, 100];
const filterDialog = ref(false);
const filterModel = ref<Record<string, any>>({});
const filterOperatorModel = ref<Record<string, FilterOperator>>({});
const isLoadingMore = ref(false);
const hasMore = ref(true);
let latestRequestId = 0;
let componentActive = true;
// Selection & grouping using composable (minimal-risk wiring)
const selection = useTableSelection(items, {
  // Bulk actions can operate on more than one row.  Keep the caller's
  // multiSelect choice instead of forcing radio-style selection.
  multiSelect: props.multiSelect,
  uniqueKey: props.uniqueKey as any,
  groupBy: props.groupBy as any,
  defaultExpanded: props.defaultExpanded
});

function resolveFilter(raw: Record<string, any>) {
  if (props.filterAdapter) {
    return props.filterAdapter(raw);
  }

  return defaultFilterAdapter(raw);
}

// Override toggleSelection in bulk mode to ensure single selection
const originalToggleSelection = selection.toggleSelection;
selection.toggleSelection = (item: any) => {
  if (props.bulkMode && !props.multiSelect) {
    // In bulk mode, always clear and select only this item
    selection.clearSelection();
    selection.selectedItems.value = [item];
  } else {
    // Normal behavior for non-bulk mode
    originalToggleSelection(item);
  }
};
const selectedItems = selection.selectedItems;
const selectAll = computed({
  get: () => selection.allSelected.value,
  set: (val: boolean) => {
    if (val) {
      selection.toggleSelectAll();
    } else {
      selection.clearSelection();
    }
  }
});
const groupedItems = selection.groupedItems as unknown as Ref<
  Array<{ groupKey: string | number; groupLabel: string; items: any[]; isExpanded: boolean; count: number }>
>;

// Computed flag to determine if any actions should be shown
const hasAnyActions = computed(() => {
  // If bulkMode is true, don't show actions column in table
  if (props.bulkMode) {
    return false;
  }

  const hasCrudActions = Array.isArray(props.actions) && props.actions.length > 0;
  const hasRoutes = !!props.routes && (typeof props.routes === 'function' || Object.keys(props.routes).length > 0);
  const hasDownloadLinks = !!props.downloadLink && Object.keys(props.downloadLink).length > 0;
  const hasCustomActions = Array.isArray(props.customActions) && props.customActions.length > 0;
  const hasCustomButtons = (Array.isArray(props.customButtons) && props.customButtons.length > 0) || !!props.customButtonsFn;
  return hasCrudActions || hasRoutes || hasDownloadLinks || hasCustomActions || hasCustomButtons;
});

// Function to get routes for a specific item
const getRoutesForItem = (item: any): Record<string, string> => {
  if (!props.routes) return {};
  if (typeof props.routes === 'function') {
    return props.routes(item);
  }
  return props.routes;
};

// A column starts at the width of its heading. This provides a predictable,
// compact baseline while explicit consumer widths remain fully authoritative.
const estimateColumnWidth = (header: Header): number => {
  if (header.width) return header.width;

  const titleLength = [...(header.title || '')].length;
  const sortIconSpace = header.sortable === false ? 0 : 22;
  const contentWidth = titleLength * 10 + 32 + sortIconSpace;
  return Math.min(Math.max(contentWidth, 88), 280);
};

const getCellTooltipText = (value: unknown, column: { width?: number | string }): string | undefined => {
  if (value === null || value === undefined || value === '') return undefined;

  const text = String(value);
  const columnWidth = typeof column.width === 'number' ? column.width : Number.parseFloat(column.width ?? '') || 88;
  const availableWidth = Math.max(columnWidth - 32, 1);
  return [...text].length * 8.5 > availableWidth ? text : undefined;
};

// Explicit consumer widths always win; otherwise the heading defines the width.
const autoHeaders = computed(() => {
  return props.headers.map((h) => ({
    ...h,
    width: estimateColumnWidth(h)
  }));
});

const internalVisibleColumns = ref<string[] | null>(null);
const configurableHeaders = computed(() =>
  autoHeaders.value.filter((header) => typeof header.key === 'string' && header.key.length > 0 && header.title)
);
const sortableHeaders = computed(() => configurableHeaders.value.filter((header) => header.sortable !== false));
const visibleDataColumnKeys = computed(() => internalVisibleColumns.value ?? configurableHeaders.value.map((header) => header.key));
const mobileCardsEnabled = computed(() => props.mobileCardView && !props.groupBy);
const mobileCardHeaders = computed(() =>
  configurableHeaders.value
    .filter((header) => !header.mobileHidden && isColumnVisible(header.key))
    .sort((left, right) => (left.mobilePriority ?? Number.MAX_SAFE_INTEGER) - (right.mobilePriority ?? Number.MAX_SAFE_INTEGER))
);
const mobileSummaryHeaders = computed(() => {
  if (props.mobileCardFields.length > 0) {
    const order = new Map(props.mobileCardFields.map((key, index) => [key, index]));
    return mobileCardHeaders.value.filter((header) => order.has(header.key)).sort((a, b) => order.get(a.key)! - order.get(b.key)!);
  }
  return mobileCardHeaders.value.slice(0, Math.max(1, props.mobileCardFieldCount));
});
const mobileDetailHeaders = computed(() => {
  const summaryKeys = new Set(mobileSummaryHeaders.value.map((header) => header.key));
  return mobileCardHeaders.value.filter((header) => !summaryKeys.has(header.key));
});
const mobileTitleHeader = computed(
  () =>
    mobileCardHeaders.value.find((header) => header.key === props.mobileTitleKey) ??
    mobileSummaryHeaders.value[0] ??
    mobileCardHeaders.value[0]
);
const mobileDisplaySummaryHeaders = computed(() =>
  mobileSummaryHeaders.value.filter((header) => header.key !== mobileTitleHeader.value?.key)
);

const isMobileCardExpanded = (item: TableItem): boolean => expandedMobileCards.value.has(getUniqueValue(item));
const toggleMobileCard = (item: TableItem): void => {
  const key = getUniqueValue(item);
  const next = new Set(expandedMobileCards.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expandedMobileCards.value = next;
};
const tableSortBy = computed({
  get: () => (sortBy.value ? [sortBy.value] : []),
  set: (value: Array<{ key: string; order: 'asc' | 'desc' }>) => {
    sortBy.value = value[0] ?? null;
  }
});
const selectedSortKey = computed({
  get: () => sortBy.value?.key ?? null,
  set: (key: string | null) => {
    sortBy.value = key ? { key, order: sortBy.value?.order ?? 'asc' } : null;
  }
});
const selectedSortOrder = computed({
  get: () => sortBy.value?.order ?? 'asc',
  set: (order: 'asc' | 'desc') => {
    if (sortBy.value) sortBy.value = { ...sortBy.value, order };
  }
});

watch(
  () => props.visibleColumns,
  (keys) => {
    internalVisibleColumns.value = Array.isArray(keys) ? [...new Set(keys)] : null;
  },
  { immediate: true }
);

function isColumnVisible(key: string): boolean {
  return visibleDataColumnKeys.value.includes(key);
}

function setColumnVisible(key: string, visible: boolean): void {
  const available = configurableHeaders.value.map((header) => header.key);
  const next = visible
    ? available.filter((columnKey) => columnKey === key || visibleDataColumnKeys.value.includes(columnKey))
    : visibleDataColumnKeys.value.filter((columnKey) => columnKey !== key);

  internalVisibleColumns.value = next;
  emit('update:visibleColumns', next);
  emit('column-visibility-change', next);
}

function setItemsPerPage(value: number | string | null): void {
  const next = Number(value);
  if (!Number.isFinite(next) || next < 1 || next === itemsPerPage.value) return;

  itemsPerPage.value = next;
  currentPage.value = 1;
  emit('page-size-change', next);
  debouncedFetchData();
}

const selectionHeader = { title: '', key: 'selection', sortable: false, width: 50 } as const;

const buildTableHeaders = () => {
  const visibleHeaders = autoHeaders.value.filter((header) => isColumnVisible(header.key));
  const base = [...(props.selectable ? [selectionHeader] : []), ...visibleHeaders];
  if (!hasAnyActions.value) return base;
  return [...base, { title: ui.t('actions'), key: 'actions', sortable: false, width: computeActionColumnWidth(props) }];
};

const groupedHeaders = computed(() => buildTableHeaders());
const normalHeaders = computed(() => buildTableHeaders());

const hasAutocomplete = (header: Header): header is EnhancedHeader => {
  return Boolean((header as EnhancedHeader).autocompleteItems);
};

const resolveAutocompleteItems = (header: Header, context?: Record<string, any>): any[] => {
  const enhancedHeader = header as EnhancedHeader;
  const source = enhancedHeader.autocompleteItems;

  if (!source) return [];

  try {
    if (typeof source === 'function') {
      const baseContext = context ?? formModel.value;
      return source(baseContext) ?? [];
    }

    if (isRef(source)) {
      return source.value ?? [];
    }

    const resolved = unref(source);
    return Array.isArray(resolved) ? resolved : [];
  } catch (error) {
    reportError('Error resolving autocomplete items for header:', header.key, error);
    return [];
  }
};

const hasActiveInlineFilters = computed(() => {
  return Object.values(filterModel.value).some((val) => val !== null && val !== undefined && val !== '');
});

const resolveHeaderDefaultValue = (header: Header, context: Record<string, any>): any => {
  const rawDefault = header.defaultValue;

  if (rawDefault === undefined) {
    return undefined;
  }

  try {
    if (typeof rawDefault === 'function') {
      return rawDefault(context);
    }

    if (isRef(rawDefault)) {
      return unref(rawDefault);
    }

    return rawDefault;
  } catch (error) {
    reportError('Error resolving default value for header:', header.key, error);
    return undefined;
  }
};

const resolveAutocompleteItemTitle = (header: Header): string => {
  return (header as EnhancedHeader).autocompleteItemTitle ?? 'title';
};

const resolveAutocompleteItemValue = (header: Header): string => {
  return (header as EnhancedHeader).autocompleteItemValue ?? 'value';
};

const resolveAutocompleteReturnObject = (header: Header): boolean => {
  const value = (header as EnhancedHeader).autocompleteReturnObject;
  return value !== false;
};

const resolveAutocompleteMultiple = (header: Header): boolean => {
  return (header as EnhancedHeader).autocompleteMultiple === true;
};

// Filter headers to exclude fields marked with excludeFromForm
const formHeaders = computed((): Header[] => {
  return props.headers.filter((header) => !header.excludeFromForm) as Header[];
});

// Helper functions to check header type
const getHeaderType = (header: Header): string | undefined => {
  // Use type property if available, otherwise fall back to legacy boolean props
  if (header.type) {
    return header.type.toLowerCase();
  }
  // Backward compatibility with legacy props
  if (header.isDate) return 'date';
  if (header.textarea) return 'textarea';
  if (header.toggleSwitch) return 'toggle';
  return undefined;
};

const isDateHeader = (header: Header): boolean => {
  const type = getHeaderType(header);
  return type === 'date';
};

const isMoneyHeader = (header: Header): boolean => {
  const type = getHeaderType(header);
  return type === 'money';
};

const isTextareaHeader = (header: Header): boolean => {
  const type = getHeaderType(header);
  return type === 'textarea';
};

const isToggleHeader = (header: Header): boolean => {
  const type = getHeaderType(header);
  return type === 'toggle' || type === 'toggleswitch';
};

const getFieldInputType = (header: Header): string | undefined => {
  const type = getHeaderType(header);
  // Return HTML input type for text fields (e.g., 'number', 'email', etc.)
  if (type && !['date', 'textarea', 'money', 'toggle', 'toggleswitch', 'autocomplete'].includes(type)) {
    return type;
  }
  return undefined;
};

const resolveHeaderKey = (header: Header): string => header.key;
const resolveHeaderTitle = (header: Header): string => header.title;
const isHeaderDisabled = (header: Header): boolean => header.editable === false;

// Helper function to get unique value from item
const getUniqueValue = (item: any): string | number => {
  if (typeof props.uniqueKey === 'function') {
    return props.uniqueKey(item);
  }

  if (typeof props.uniqueKey === 'string') {
    // Handle nested properties like "user.id"
    return props.uniqueKey.split('.').reduce((obj, key) => obj?.[key], item);
  }

  // Fallback to id
  return item.id;
};

// Note: Grouping logic is handled by useTableSelection composable

// Selection methods
const toggleSelection = (item: any) => {
  if (!props.selectable) return;
  selection.toggleSelection(item);
  emit('update:selectedItems', selectedItems.value);
  emit('selection-change', selectedItems.value);
};

const toggleSelectAll = () => {
  if (!props.selectable || !props.multiSelect) return;
  selection.toggleSelectAll();
  emit('update:selectedItems', selectedItems.value);
  emit('selection-change', selectedItems.value);
};

// Group toggle function with additional safety
const toggleGroup = (groupKey: string | number) => {
  // Small delay to ensure any focus/initialization issues are resolved
  setTimeout(() => {
    selection.toggleGroup(groupKey);
  }, 0);
};

// Expand all groups
const expandAllGroups = () => selection.expandAllGroups();

// Collapse all groups
const collapseAllGroups = () => selection.collapseAllGroups();

const isSelected = (item: any) => selection.isSelected(item);

// Computed properties for selection
const selectedCount = computed(() => selectedItems.value.length);
const hasSelection = computed(() => selectedItems.value.length > 0);

// Check if selected items are still present in current filtered data
const validSelectedItems = computed(() => {
  if (!props.selectable || !props.bulkMode) return selectedItems.value;

  // Filter selected items to only include those that exist in current items
  return selectedItems.value.filter((selectedItem) => {
    const uniqueValue = getUniqueValue(selectedItem);
    return items.value.some((item) => getUniqueValue(item) === uniqueValue);
  });
});

// Check if we have valid selections for bulk mode
const hasValidSelection = computed(() => {
  if (!props.selectable || !props.bulkMode) return hasSelection.value;
  return validSelectedItems.value.length > 0;
});

// Clear selection method
const clearSelection = () => {
  selection.clearSelection();
  emit('update:selectedItems', selectedItems.value);
  emit('selection-change', selectedItems.value);
};

const base64ToBlob = (base64: string, mimeType: string) => {
  const cleanedBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
  const byteCharacters = atob(cleanedBase64);
  const byteNumbers = new Array(byteCharacters.length);

  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }

  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mimeType });
};

const triggerBlobDownload = (blob: Blob, filename: string) => {
  if (typeof document === 'undefined' || typeof window === 'undefined' || typeof window.URL?.createObjectURL !== 'function') {
    throw new Error('File download requires browser Blob URL support.');
  }

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;

  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    window.URL.revokeObjectURL(url);
  }
};

/** The optional `xlsx` dependency is not installed in the host application. */
class XlsxUnavailableError extends Error {}

const handleExportClientSide = async () => {
  const sourceItems: TableItem[] = (props.items && props.items.length ? props.items : items.value) ?? [];

  if (!sourceItems.length) return;

  // Lazy-load the (large) Excel library only when the user actually exports,
  // so it is not part of the initial bundle.
  let XLSXmod: typeof import('xlsx');
  try {
    XLSXmod = await import('xlsx');
  } catch (error) {
    throw new XlsxUnavailableError(
      'Client-side Excel export requires the optional "xlsx" dependency. Install it with "npm install xlsx".',
      {
        cause: error
      }
    );
  }
  const XLSX: any = (XLSXmod as any).default ?? XLSXmod;

  const headers = props.headers.filter((h: Header) => h.key && h.title);

  const now = new Date();

  const exportDate = now.toLocaleDateString('fa-IR') + ' ' + now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

  const title = props.exportFileName || ui.t('exportReport');

  const moneyAmounts: Record<string, ExportAmount[]> = {};

  const rows = sourceItems.map((item: TableItem) => {
    const row: Record<string, any> = {};

    headers.forEach((h) => {
      let value = h.nestedKey ? (item[h.key] as any)?.[h.nestedKey] : item[h.key];

      if (h.type === 'money') {
        value = toExportAmount(value);
        (moneyAmounts[h.title] ??= []).push(value);
      }

      if (typeof value === 'boolean') value = value ? ui.t('yes') : ui.t('no');

      row[h.title] = value ?? '';
    });

    return row;
  });

  const totalRow: Record<string, any> = {};

  headers.forEach((h, i) => {
    if (h.type === 'money') totalRow[h.title] = sumExportAmounts(moneyAmounts[h.title] ?? []);
    else if (i === 0) totalRow[h.title] = ui.t('total');
    else totalRow[h.title] = '';
  });

  rows.push(totalRow);

  // `origin` is not part of JSON2SheetOpts' type (it's a no-op for json_to_sheet),
  // cast to satisfy the type-checker without changing runtime behavior.
  const ws = XLSX.utils.json_to_sheet(rows, { origin: 'A4' } as any);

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
};

const handleExport = async () => {
  try {
    exportLoading.value = true;

    // ۱. ساختن پارامترها مطابق fetchData
    const rawFilter = buildFilterParams();
    const finalFilter = resolveFilter(rawFilter);
    const hasExternalCriteria = externalCriteria.value && Object.keys(externalCriteria.value).length > 0;

    let params: Record<string, unknown> = {
      ...(hasExternalCriteria ? {} : finalFilter),
      ...props.queryParams,
      ...(externalCriteria.value || {})
    };

    if (props.showPagination !== false) {
      params = {
        ...params,
        page: currentPage.value - 1,
        size: itemsPerPage.value
      };
    }

    // ۲. گرفتن خروجی اکسل از سرور
    const response = await api.exportExcel(params, props.exportUrl);

    // ۳. چون response.data یک Base64 string است، باید decode شود
    const base64Data =
      typeof response.data === 'string' ? response.data : response.data?.data || response.data?.file || response.data?.content || '';

    if (!base64Data || typeof base64Data !== 'string') {
      throw new Error('Export response is not a valid base64 string.');
    }

    const blob = base64ToBlob(base64Data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

    // ۴. دانلود فایل
    triggerBlobDownload(blob, props.exportFileName || 'export.xlsx');
  } catch (err) {
    reportError('Export Error:', err);
    showExportFailure(ui.t('exportFailed'));
  } finally {
    exportLoading.value = false;
  }
};

/** Developer detail goes to diagnostics; the user always gets a localized, visible message. */
const showExportFailure = (message: string) => {
  error.value = message;
  snackbarMessage.value = message;
  snackbar.value = true;
};

const onExportClick = async () => {
  // اگر آدرس URL برای اکسل سروری داشتیم
  if (props.exportUrl) {
    await handleExport(); // همان متد قدیمی که به API درخواست می‌زد
  }
  // در غیر این صورت از دیتای موجود در جدول استفاده کن
  else {
    exportLoading.value = true;
    try {
      await handleExportClientSide();
    } catch (exportError) {
      reportError('Client Export Error:', exportError);
      showExportFailure(exportError instanceof XlsxUnavailableError ? ui.t('exportUnavailable') : ui.t('exportFailed'));
    } finally {
      exportLoading.value = false;
    }
  }
};

// Method for single item selection in bulk mode
const selectSingleItem = (item: any) => {
  if (props.multiSelect) {
    selection.toggleSelection(item);
    emit('update:selectedItems', selectedItems.value);
    emit('selection-change', selectedItems.value);
    return;
  }
  // Clear all selections first
  selection.clearSelection();
  // Force select only this item (don't use toggle)
  selection.selectedItems.value = [item];
  // Emit the change
  emit('update:selectedItems', selectedItems.value);
  emit('selection-change', selectedItems.value);
};

// Computed for radio group value
const radioGroupValue = computed(() => {
  return selectedItems.value.length > 0 ? getUniqueValue(selectedItems.value[0]) : null;
});

// Memoize computed properties
const cleanFilterModel = computed(() => {
  const model = { ...filterModel.value };
  Object.keys(model).forEach((key) => {
    if (model[key] === null || model[key] === undefined || model[key] === '') {
      delete model[key];
    }
  });
  return model;
});

// Label map for Java-style filter operators (for UI only)
const FILTER_OPERATOR_LABEL_KEYS: Record<FilterOperator, UiMessageKey> = {
  equals: 'filterEquals',
  notEquals: 'filterNotEquals',
  contains: 'filterContains',
  doesNotContain: 'filterDoesNotContain',
  in: 'filterIn',
  specified: 'filterSpecified',
  greaterThan: 'filterGreaterThan',
  lessThan: 'filterLessThan',
  greaterThanOrEqual: 'filterGreaterThanOrEqual',
  lessThanOrEqual: 'filterLessThanOrEqual'
};

const getHeaderFilterOperators = (header: Header): Array<{ value: FilterOperator; label: string }> => {
  const configured = (header as any).filterOperators as FilterOperator[] | undefined;
  const effective: FilterOperator[] = configured && configured.length > 0 ? configured : (['equals', 'contains', 'in'] as FilterOperator[]);
  return effective.map((op) => ({
    value: op,
    label: FILTER_OPERATOR_LABEL_KEYS[op] ? ui.t(FILTER_OPERATOR_LABEL_KEYS[op]) : op
  }));
};

const getDefaultFilterOperator = (header: Header): FilterOperator => {
  const configured = (header as any).defaultFilterOperator as FilterOperator | undefined;
  return configured || 'equals';
};

// Check if a header has filter operators configured (Java-style filtering)
const hasFilterOperators = (header: Header): boolean => {
  const operators = (header as any).filterOperators as FilterOperator[] | undefined;
  return Array.isArray(operators) && operators.length > 0;
};

// Build backend-ready filter params
// - If header has filterOperators configured: Java-style (field.equals, field.in, ...)
// - Otherwise: Normal format (field=value)
const buildFilterParams = (): Record<string, unknown> => {
  // For custom filterComponent we keep legacy behavior and send model as-is
  if (props.filterComponent) {
    return cleanFilterModel.value;
  }

  const base: Record<string, unknown> = {};

  Object.entries(cleanFilterModel.value).forEach(([key, value]) => {
    // Find the header for this key
    const header = props.headers.find((h) => h.key === key);

    // Only use Java-style operators if header has filterOperators configured
    if (header && hasFilterOperators(header)) {
      const op: FilterOperator = filterOperatorModel.value[key] || getDefaultFilterOperator(header);
      const paramKey = `${key}.${op}`;

      if (op === 'in' && Array.isArray(value)) {
        base[paramKey] = value.join(',');
      } else if (op === 'specified') {
        // Backend usually expects boolean for "specified"
        base[paramKey] = Boolean(value);
      } else {
        base[paramKey] = value;
      }
    } else {
      // Normal format: send value directly without operator suffix
      base[key] = value;
    }
  });

  return base;
};

/**
 * Fetches data from server using current filters, query params, and pagination.
 * Converts date fields to Shamsi for display and computes grouping/selection state.
 * @param queryParams Optional extra query params to merge with filter and pagination
 */
const fetchData = async (queryParams?: Record<string, unknown>) => {
  // Requests are not cancelled, so sequence them. Only the newest request may
  // publish state or clear loading; this prevents stale responses winning races.
  const requestId = ++latestRequestId;
  loading.value = true;
  error.value = null;

  try {
    /* =========================
     * 1. Build Raw Filters
     ========================= */
    const rawFilter = buildFilterParams();

    /* =========================
     * 2. Apply Adapter (Criteria)
     ========================= */
    const finalFilter = resolveFilter(rawFilter);

    /* =========================
     * 3. Merge All Params
     ========================= */
    const hasExternalCriteria = externalCriteria.value && Object.keys(externalCriteria.value).length > 0;

    let params: Record<string, unknown> = {
      ...(hasExternalCriteria ? {} : finalFilter),
      ...props.queryParams,
      ...(externalCriteria.value || {})
    };

    if (queryParams) {
      params = {
        ...params,
        ...queryParams
      };
    }

    // Spring-style server sorting. The selected header key is deliberately
    // forwarded as-is so consumers do not need a second field-name mapping.
    if (sortBy.value) {
      params.sort = `${sortBy.value.key},${sortBy.value.order}`;
    }

    /* =========================
     * 4. Pagination
     ========================= */
    const shouldPaginate = props.showPagination !== false;

    const requestParams = shouldPaginate
      ? {
          ...params,
          page: currentPage.value - 1,
          size: itemsPerPage.value
        }
      : params;

    /* =========================
     * 5. API Call
     ========================= */
    const response = (await api.fetch(requestParams)) as ApiResponse<TableItem>;

    if (!componentActive || requestId !== latestRequestId) return;

    /* =========================
     * 6. Normalize Response
     ========================= */
    let serverRawData: any[] = [];

    if (shouldPaginate) {
      serverRawData = response.data?.content ?? [];
    } else {
      if (Array.isArray(response.data)) {
        serverRawData = response.data;
      } else if (Array.isArray(response.data?.content)) {
        serverRawData = response.data.content;
      } else if (response.data && typeof response.data === 'object') {
        serverRawData = [response.data];
      }
    }

    const serverData = Array.isArray(serverRawData) ? serverRawData : [];

    /* =========================
     * 7. Post Process (Dates)
     ========================= */
    originalServerData.value = serverData;

    items.value = serverData.map((item: Record<string, any>) => {
      const newItem = { ...item };

      props.headers.forEach((header) => {
        if (isDateHeader(header) && newItem[header.key]) {
          try {
            newItem[header.key] = DateConverter.toShamsi(newItem[header.key]);
          } catch (e) {
            reportError(`Date convert error: ${header.key}`, e);
          }
        }
      });

      return newItem;
    });

    /* =========================
     * 8. Pagination Meta
     ========================= */
    if (shouldPaginate && response.data?.page) {
      totalSize.value = response.data.page.totalElements;
      totalPages.value = response.data.page.totalPages;
      hasMore.value = currentPage.value < response.data.page.totalPages;
    } else {
      totalSize.value = serverData.length;
      totalPages.value = 1;
      hasMore.value = false;
    }

    /* =========================
     * 9. Default Selection
     ========================= */
    if (props.defaultSelected && items.value.length && props.defaultSelected in items.value[0]) {
      const defaultSelectedItems = items.value.filter((item) => item[props.defaultSelected!] === true);

      selectedItems.value = [...defaultSelectedItems];

      emit('update:selectedItems', selectedItems.value);
      emit('selection-change', selectedItems.value);
    }
  } catch (err: any) {
    if (!componentActive || requestId !== latestRequestId) return;
    /* =========================
     * 10. Error Handling
     ========================= */
    if (err.response) {
      error.value = `${ui.t('serverError')}: ${err.response.status}`;
    } else if (err.request) {
      error.value = ui.t('networkError');
    } else {
      error.value = ui.t('unexpectedError');
    }

    reportError(err);
  } finally {
    if (componentActive && requestId === latestRequestId) {
      loading.value = false;
    }
  }
};

// Add debounced version after fetchData definition
const debouncedFetchData = useDebounceFn(fetchData, 300);

// Update watcher to use debounced function
// Skip automatic refetching when using custom filter component (it handles apply via @apply event)
watch(
  [cleanFilterModel],
  () => {
    if (!props.filterComponent && props.autoFetch && initialized.value) {
      debouncedFetchData();
    }
  },
  { deep: true }
);

watch(
  sortBy,
  () => {
    if (!initialized.value) return;
    currentPage.value = 1;
    debouncedFetchData();
  },
  { deep: true }
);

// Watch for pageSize prop changes
watch(
  () => props.pageSize,
  (newPageSize) => {
    itemsPerPage.value = newPageSize;
    // Reset to first page when page size changes
    currentPage.value = 1;
    // Refetch data with new page size
    debouncedFetchData();
  }
);

// Watch for items changes and clear invalid selections
watch(
  () => items.value,
  (newItems) => {
    if (props.selectable && props.bulkMode && selectedItems.value.length > 0) {
      // Check if any selected items are no longer in the current data
      const invalidSelections = selectedItems.value.filter((selectedItem) => {
        const uniqueValue = getUniqueValue(selectedItem);
        return !newItems.some((item) => getUniqueValue(item) === uniqueValue);
      });

      // If there are invalid selections, remove them
      if (invalidSelections.length > 0) {
        const validSelections = selectedItems.value.filter((selectedItem) => {
          const uniqueValue = getUniqueValue(selectedItem);
          return newItems.some((item) => getUniqueValue(item) === uniqueValue);
        });

        selectedItems.value = validSelections;
        emit('update:selectedItems', selectedItems.value);
        emit('selection-change', selectedItems.value);
      }
    }
  },
  // Only row membership matters here (rows are compared by unique key), so watch
  // array mutations without traversing every field of every row.
  { deep: 1 }
);

// Cleanup on component unmount
onBeforeUnmount(() => {
  componentActive = false;
  latestRequestId++;
});

// Use custom axios instance if provided, otherwise use configured/default instance
// Make it accessible to all functions in this component
const componentAxiosInstance = props.axiosInstance || getAxiosInstance();
const api = apiService(componentAxiosInstance, props.apiResource);
const customActionDialog = ref(false);
const customActionComponent = shallowRef<Component | null>(null);
const customActionItem = ref<any>(null);

// Text preview dialog state
const textPreviewDialog = ref(false);
const previewText = ref('');
const previewTitle = ref('');
const previewItem = ref<any>(null);

// Add scroll event handler
const handleScroll = async (event: Event) => {
  if (!props.enableInfiniteScroll) return;
  const target = event.target as HTMLElement;
  const { scrollTop, scrollHeight, clientHeight } = target;

  // Check if we're near the bottom (within 100px)
  if (scrollHeight - scrollTop - clientHeight < 100 && !isLoadingMore.value && hasMore.value) {
    await loadMore();
  }
};

/**
 * Loads next page and appends to current items. Preserves selection defaults.
 */
const loadMore = async () => {
  if (!props.enableInfiniteScroll || isLoadingMore.value || !hasMore.value) return;

  isLoadingMore.value = true;
  currentPage.value++;

  try {
    const rawFilter = buildFilterParams();
    const finalFilter = resolveFilter(rawFilter);
    const hasExternalCriteria = externalCriteria.value && Object.keys(externalCriteria.value).length > 0;
    const params = {
      ...(hasExternalCriteria ? {} : finalFilter),
      ...props.queryParams,
      ...(externalCriteria.value || {}),
      page: currentPage.value - 1,
      size: itemsPerPage.value
    };

    const response = (await api.fetch(params)) as ApiResponse<TableItem>;
    const newItems = response.data?.content ?? [];

    // Convert dates to Shamsi format
    const formattedItems = newItems.map((item: Record<string, any>) => {
      const newItem = { ...item };
      props.headers.forEach((header) => {
        if (isDateHeader(header) && newItem[header.key]) {
          try {
            newItem[header.key] = DateConverter.toShamsi(newItem[header.key]);
          } catch (error) {
            reportError(`Error converting date for field ${header.key}:`, error);
          }
        }
      });
      return newItem;
    });

    items.value = [...items.value, ...formattedItems];
    const pageMeta = response.data?.page;
    hasMore.value = pageMeta ? currentPage.value < pageMeta.totalPages : false;

    // Auto-select new items if defaultSelected prop is provided
    if (props.defaultSelected && props.selectable) {
      const newSelectedItems = formattedItems.filter((item: any) => item[props.defaultSelected!] === true);
      if (newSelectedItems.length > 0) {
        selectedItems.value = [...selectedItems.value, ...newSelectedItems];
        emit('update:selectedItems', selectedItems.value);
        emit('selection-change', selectedItems.value);
      }
    }
  } catch (err) {
    reportError('Error loading more items:', err);
    currentPage.value--; // Revert page number on error
  } finally {
    isLoadingMore.value = false;
  }
};

// Expose methods to parent component
defineExpose({
  fetchData,
  closeDialog: () => {
    dialog.value = false;
  },
  getItems: () => items.value,
  getSelectedItems: () => selectedItems.value,
  clearSelection: () => {
    selectedItems.value = [];
    selectAll.value = false;
  },
  // Grouping methods (handled by useTableSelection composable)
  groupedItems,
  toggleGroup,
  expandAllGroups,
  collapseAllGroups,
  formModel,
  getFilters,
  setCriteria
});

/**
 * Opens the create/edit dialog and normalizes date fields for editing.
 */
const openDialog = (item?: any) => {
  editedItem.value = item ? { ...item } : {};
  isEditing.value = !!item;
  dialog.value = true;
  if (props.formOwnsSubmit && props.formComponent) emit('form-open');

  if (!isEditing.value) {
    const defaultContext: Record<string, any> = { ...editedItem.value };

    for (const header of props.headers) {
      // Initialize toggle fields to false if not provided
      if (isToggleHeader(header) && editedItem.value![header.key] === undefined) {
        editedItem.value![header.key] = false;
        defaultContext[header.key] = false;
        continue;
      }

      if (header.defaultValue === undefined) {
        continue;
      }

      const resolvedDefault = resolveHeaderDefaultValue(header, defaultContext);
      if (resolvedDefault !== undefined) {
        editedItem.value![header.key] = resolvedDefault;
        defaultContext[header.key] = resolvedDefault;
      }
    }
  }

  // Sync form model with editedItem
  formModel.value = { ...editedItem.value };

  // Normalize autocomplete fields based on header configuration
  props.headers.forEach((header) => {
    if (!hasAutocomplete(header)) return;

    const enhancedHeader = header as EnhancedHeader;
    const currentValue = formModel.value[header.key];
    const valueKey = resolveAutocompleteItemValue(header);

    if (enhancedHeader.autocompleteReturnObject === false) {
      if (Array.isArray(currentValue)) {
        formModel.value[header.key] = currentValue.map((item: any) => (item && typeof item === 'object' ? (item[valueKey] ?? null) : item));
      } else if (currentValue && typeof currentValue === 'object') {
        formModel.value[header.key] = currentValue[valueKey] ?? null;
      }
    }
  });

  // Ensure date fields in edit mode are in Gregorian YYYY-MM-DD for the date picker
  if (isEditing.value) {
    try {
      props.headers.forEach((header) => {
        if (isDateHeader(header)) {
          const v = formModel.value[header.key];
          if (typeof v === 'string' && v.includes('/')) {
            // Convert Shamsi jYYYY/jMM/jDD -> YYYY-MM-DD for picker
            formModel.value[header.key] = DateConverter.toGregorian(v);
          } else if (typeof v === 'string' && v.includes('T')) {
            // Normalize ISO to YYYY-MM-DD for picker
            formModel.value[header.key] = v.split('T')[0];
          }
        }
      });
    } catch (e) {
      reportError('Error normalizing date fields for edit form:', e);
    }
  }
};

const openDeleteDialog = (item: any) => {
  itemToDelete.value = item;
  deleteDialog.value = true;
};

const groupDeleteDialog = ref(false);

const openGroupDeleteDialog = () => {
  groupDeleteDialog.value = true;
};

const deleteGroupItems = async () => {
  try {
    const selectedIds = validSelectedItems.value.map((item) => getUniqueValue(item));

    // Use bulk delete endpoint with comma-separated IDs
    const idsParam = selectedIds.join(',');
    await api.delete(`?ids=${idsParam}`);

    groupDeleteDialog.value = false;
    clearSelection();
    await fetchData();

    snackbarMessage.value = ui.t('itemsDeleted', { count: selectedIds.length });
    snackbar.value = true;
  } catch (err) {
    reportError('Bulk delete failed:', err);
    snackbarMessage.value = ui.t('bulkDeleteFailed');
    snackbar.value = true;
  }
};

/**
 * Persists the current form model, converting date fields back to Gregorian
 * (optionally with timezone) before sending to the API. Refreshes the table.
 */
const saveItem = async () => {
  if (!formModel.value) return;

  try {
    // Normalize dates before saving
    const dataToSave = { ...formModel.value };

    // Remove fields that are excluded from form (e.g., createdAt, updatedAt)
    props.headers.forEach((header) => {
      if (header.excludeFromForm && dataToSave[header.key] !== undefined) {
        delete dataToSave[header.key];
      }
    });

    props.headers.forEach((header) => {
      if (isDateHeader(header) && dataToSave[header.key]) {
        try {
          const raw = dataToSave[header.key];
          if (typeof raw === 'string') {
            const toIsoWithOffset = (ymd: string) => {
              const [y, m, d] = ymd.split('-').map(Number);
              const local = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
              const offsetMin = -local.getTimezoneOffset();
              const sign = offsetMin >= 0 ? '+' : '-';
              const abs = Math.abs(offsetMin);
              const hh = String(Math.floor(abs / 60)).padStart(2, '0');
              const mm = String(abs % 60).padStart(2, '0');
              const mm2 = String(m).padStart(2, '0');
              const dd2 = String(d).padStart(2, '0');
              return `${y}-${mm2}-${dd2}T00:00:00${sign}${hh}:${mm}`;
            };

            if (raw.includes('/')) {
              // Shamsi jYYYY/jMM/jDD -> Gregorian YYYY-MM-DD
              const greg = DateConverter.toGregorian(raw);
              dataToSave[header.key] = props.dateWithTimezone ? toIsoWithOffset(greg) : greg;
            } else if (raw.includes('T')) {
              // ISO string -> keep as is or trim time if not requested
              dataToSave[header.key] = props.dateWithTimezone ? raw : raw.split('T')[0];
            } else {
              // Already YYYY-MM-DD
              dataToSave[header.key] = props.dateWithTimezone ? toIsoWithOffset(raw) : raw;
            }
          }
        } catch (error) {
          reportError(`Error converting date for field ${header.key}:`, error);
        }
      }

      // Clean up and enrich autocomplete arrays
      if (hasAutocomplete(header)) {
        const enhancedHeader = header as EnhancedHeader;
        const currentValue = dataToSave[header.key];
        const valueKey = resolveAutocompleteItemValue(header);

        if (enhancedHeader.autocompleteMultiple && Array.isArray(currentValue)) {
          // Get the current autocomplete items to match against
          const autocompleteItems = resolveAutocompleteItems(header, dataToSave);

          // Process each item: match with autocomplete items to get full object data
          const processedArray = currentValue
            .map((item: any) => {
              // Remove null/undefined items
              if (item === null || item === undefined) {
                return null;
              }

              // If autocompleteReturnObject is true, try to match with full object from items list
              if (enhancedHeader.autocompleteReturnObject !== false) {
                // If item is not an object, skip it
                if (typeof item !== 'object') {
                  return null;
                }

                // Check if object has null properties - try to find full object from autocomplete items
                const itemValue = valueKey && item[valueKey];
                if (itemValue !== null && itemValue !== undefined) {
                  // Try to find the full object in autocomplete items
                  const fullItem = autocompleteItems.find((autocompleteItem: any) => {
                    const autocompleteValue = autocompleteItem[valueKey];
                    return autocompleteValue !== null && autocompleteValue !== undefined && String(autocompleteValue) === String(itemValue);
                  });

                  // If we found a full item, use it; otherwise use the current item
                  if (fullItem && typeof fullItem === 'object') {
                    return fullItem;
                  }
                }

                // Check if ALL properties are null/undefined/empty string
                const propertyValues = Object.values(item);
                if (propertyValues.length === 0) {
                  return null; // Empty object with no properties
                }

                const allPropertiesEmpty = propertyValues.every((val: any) => val === null || val === undefined || val === '');

                // If all properties are empty, remove it
                if (allPropertiesEmpty) {
                  return null;
                }

                // Return the item as-is if it has at least one non-empty property
                return item;
              }

              // For non-object returns, just check if value exists
              return item !== null && item !== undefined && item !== '' ? item : null;
            })
            .filter((item: any) => item !== null && item !== undefined); // Remove nulls

          // Update the array
          dataToSave[header.key] = processedArray;
        } else if (currentValue === null || currentValue === undefined || currentValue === '') {
          // For single autocomplete, set to null if empty
          dataToSave[header.key] = null;
        } else if (enhancedHeader.autocompleteReturnObject !== false && typeof currentValue === 'object') {
          // For single autocomplete with return-object, try to match with full object
          const autocompleteItems = resolveAutocompleteItems(header, dataToSave);
          const valueKey = resolveAutocompleteItemValue(header);
          const itemValue = valueKey && currentValue[valueKey];

          if (itemValue !== null && itemValue !== undefined) {
            const fullItem = autocompleteItems.find((autocompleteItem: any) => {
              const autocompleteValue = autocompleteItem[valueKey];
              return autocompleteValue !== null && autocompleteValue !== undefined && String(autocompleteValue) === String(itemValue);
            });

            if (fullItem && typeof fullItem === 'object') {
              dataToSave[header.key] = fullItem;
            }
          }
        }
      }
    });

    if (isEditing.value) {
      await api.update(dataToSave);
      snackbarMessage.value = ui.t('itemUpdated');
    } else {
      const response = await api.create(dataToSave);
      snackbarMessage.value = ui.t('itemCreated');
      if (response.data) items.value.push(response.data);
    }

    snackbar.value = true;
    dialog.value = false;
    await fetchData();
  } catch (err) {
    reportError('Save failed:', err);
    snackbarMessage.value = ui.t('saveFailed');
    snackbar.value = true;
  }
};

/**
 * Deletes item by id and refreshes the list.
 */
const deleteItem = async (id: string) => {
  try {
    await api.delete(id);
    deleteDialog.value = false;
    items.value = items.value.filter((item) => String(getUniqueValue(item)) !== String(id));
    await fetchData();
  } catch (err) {
    reportError('Delete failed:', err);
    snackbarMessage.value = ui.t('deleteFailed');
    snackbar.value = true;
  }
};

/**
 * Navigates to a dynamic route constructed from the provided route template
 * and the selected item fields. Shows a snackbar if params are missing.
 */
const goToRoute = async (key: string, item?: any) => {
  const routes = getRoutesForItem(item);
  if (!routes || !routes[key] || !item) return;

  let routePath = routes[key];
  const missingParams: string[] = [];

  routePath = routePath.replace(/\{(\w+)}/g, (_, field) => {
    if (item[field] !== undefined) {
      return item[field];
    } else {
      missingParams.push(field);
      return `{${field}}`;
    }
  });

  if (missingParams.length > 0) {
    snackbarMessage.value = ui.t('missingDownloadParams', { params: missingParams.join(', ') });
    snackbar.value = true;
    return;
  }

  if (!router) {
    reportError('CustomDataTableV2: route actions require vue-router to be installed in the host application.');
    snackbarMessage.value = ui.t('navigationFailed');
    snackbar.value = true;
    return;
  }

  try {
    await router.push(routePath);
  } catch (navigationError) {
    reportError('Router navigation failed:', navigationError);
    error.value = ui.t('navigationFailed');
    snackbarMessage.value = ui.t('navigationFailed');
    snackbar.value = true;
  }
};

/**
 * Downloads a file from a URL present on the item. Tries fetch and falls back
 * to axios with blob response, handling common server error content types.
 */
const download = async (key: string | number, item: TableItem) => {
  if (!props.downloadLink || !item) return;

  const fileKey = props.downloadLink[key];
  const url = item[fileKey];

  if (!url || typeof url !== 'string') {
    snackbarMessage.value = ui.t('fileLinkNotFound');
    snackbar.value = true;
    return;
  }

  // Type assertion after validation
  const fileUrlString = url as string;

  try {
    // Method 1: Fetch file as blob with proper headers
    const response = await fetch(fileUrlString, {
      method: 'GET',
      headers: {
        Accept: 'application/octet-stream,application/pdf,image/*,*/*'
      },
      credentials: 'include' // Include cookies for authentication
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    // Check if response is actually a file or an error
    const contentType = response.headers.get('content-type');
    const contentLength = response.headers.get('content-length');

    // If content-type is XML, it's likely an error response
    if (contentType && contentType.includes('xml')) {
      const errorText = await response.text();
      reportError('Server returned XML error:', errorText);
      snackbarMessage.value = `${ui.t('serverError')}: ${ui.t('fileUnavailable')}`;
      snackbar.value = true;
      return;
    }

    // If content-length is very small, it might be an error
    if (contentLength && parseInt(contentLength) < 1000) {
      const responseText = await response.text();
      if (responseText.includes('error') || responseText.includes('Error')) {
        snackbarMessage.value = `${ui.t('serverError')}: ${ui.t('fileUnavailable')}`;
        snackbar.value = true;
        return;
      }
    }

    const blob = await response.blob();
    const filename = fileUrlString.split('/').pop() || 'download';
    triggerBlobDownload(blob, filename);

    snackbarMessage.value = ui.t('downloadStarted');
    snackbar.value = true;
  } catch (error) {
    reportError('Download error:', error);

    // Method 2: Try with axios instance (includes auth headers)
    try {
      const axiosResponse = await componentAxiosInstance.get(fileUrlString, {
        responseType: 'blob',
        headers: {
          Accept: 'application/octet-stream,application/pdf,image/*,*/*'
        }
      });

      // Check response type
      const contentType = axiosResponse.headers['content-type'];

      // If it's XML, convert to text to see the error
      if (typeof contentType === 'string' && contentType.includes('xml')) {
        const textResponse = await componentAxiosInstance.get(fileUrlString, {
          responseType: 'text'
        });
        reportError('Server returned XML error:', textResponse.data);
        snackbarMessage.value = `${ui.t('serverError')}: ${ui.t('fileUnavailable')}`;
        snackbar.value = true;
        return;
      }

      const blob = new Blob([axiosResponse.data]);
      const filename = fileUrlString.split('/').pop() || 'download';
      triggerBlobDownload(blob, filename);

      snackbarMessage.value = ui.t('downloadStarted');
      snackbar.value = true;
    } catch (axiosError: any) {
      reportError('Axios download error:', axiosError);

      // Try to get the error response as text
      if (axiosError.response) {
        try {
          const errorText = await componentAxiosInstance.get(fileUrlString, {
            responseType: 'text'
          });
          reportError('Server error response:', errorText.data);
        } catch (textError) {
          reportError('Could not get error text:', textError);
        }
      }

      snackbarMessage.value = ui.t('downloadFailed');
      snackbar.value = true;
    }
  }
};

/**
 * Handles pagination page change and refetches server data.
 */
const handlePageChange = (newPage: number) => {
  currentPage.value = newPage;
  debouncedFetchData();
};

// The copies below share row objects with the caller, so field edits are already
// visible; only array-level changes (replace, push, splice) need to be observed.
watch(
  () => props.selectedItems,
  (external) => {
    if (!external) return;
    selectedItems.value = [...external];
  },
  { deep: 1 }
);

watch(
  () => props.items,
  (localItems) => {
    items.value = [...(localItems ?? [])];
    totalSize.value = items.value.length;
  },
  { deep: 1 }
);

onMounted(() => {
  initialized.value = true;
  if (props.selectedItems?.length) {
    selectedItems.value = [...props.selectedItems];
  }
  if (props.autoFetch) {
    fetchData();
  }
});

const openCustomActionDialog = (action: CustomAction, item: any) => {
  customActionComponent.value = action.component;

  // Find the original server data for this item
  const originalItem = originalServerData.value.find((originalItem) => {
    const itemId = typeof props.uniqueKey === 'function' ? props.uniqueKey(item) : item[props.uniqueKey as string];
    const originalId = typeof props.uniqueKey === 'function' ? props.uniqueKey(originalItem) : originalItem[props.uniqueKey as string];
    return itemId === originalId;
  });

  // Pass original server data to custom action components
  customActionItem.value = originalItem ? { ...originalItem } : { ...item };
  customActionDialog.value = true;
};

const getColumnStyle = (column: any, item: any) => {
  const header = props.headers.find((h) => h.key === column.key);
  if (!header) return {};

  const baseStyle = header.style || {};
  if (header.conditionalStyle) {
    const conditionalStyle = header.conditionalStyle(item[column.key], item);
    return { ...baseStyle, ...conditionalStyle };
  }
  return baseStyle;
};

// Helper function to get nested object values
const getNestedValue = (obj: any, path: string) => {
  return path.split('.').reduce((current, key) => {
    return current && current[key] !== undefined ? current[key] : null;
  }, obj);
};

/**
 * Returns the display value for a cell, applying custom renderer/formatter
 * and enum translation when configured on the column header.
 */
const getTranslatedValue = (value: any, column: any, item: any) => {
  const header = props.headers.find((h) => h.key === column.key);
  if (!header) return value;

  // Use custom renderer if provided
  if (header.customRenderer) {
    return header.customRenderer(item);
  }

  // Use custom formatter if provided
  if (header.formatter) {
    return header.formatter(value, item);
  }

  // Money type formatting with separators
  if (String(header.type).toLowerCase() === 'money') {
    try {
      return formatNumberWithCommas(value ?? 0, 0);
    } catch {
      return value;
    }
  }

  if (header.translate) {
    if (header.options) {
      // Find matching option for enum value
      const option = header.options.find((opt) => opt.value === value);
      return option?.title || value;
    }
    // Fallback to basic translation if no options provided
    return translateValue(value);
  }
  return value;
};

const translateValue = (value: string) => {
  // Example translation mapping
  const translations: Record<string, UiMessageKey> = {
    ACTIVE: 'statusActive',
    INACTIVE: 'statusInactive',
    PENDING: 'statusPending',
    COMPLETED: 'statusCompleted'
  };
  return Object.hasOwn(translations, value) ? ui.t(translations[value]) : value;
};

/**
 * Truncates text if it exceeds maxTextLength and adds ellipsis
 */
const truncateText = (text: any, maxLength: number = props.maxTextLength): string => {
  if (text === null || text === undefined) return '';
  const textStr = String(text);
  if (textStr.length <= maxLength) return textStr;
  return textStr.substring(0, maxLength) + '...';
};

/**
 * Checks if text should be truncated for a specific column
 */
const shouldTruncate = (text: any, header: Header | null): boolean => {
  if (text === null || text === undefined || !header) return false;
  // If header explicitly disables truncation, don't truncate
  if (header.truncate === false) return false;
  // If global truncation is enabled and header doesn't explicitly disable it, check length
  if (props.enableTextTruncation && (header.truncate === true || header.truncate === undefined)) {
    return String(text).length > props.maxTextLength;
  }
  // If header explicitly enables truncation (even if global is off), check length
  if (header.truncate === true) {
    return String(text).length > props.maxTextLength;
  }
  return false;
};

/**
 * Gets the header configuration for a column key
 */
const getHeaderForColumn = (columnKey: string): Header | null => {
  return props.headers.find((h) => h.key === columnKey) || null;
};

/**
 * Checks if copy button should be shown for a specific column
 */
const shouldShowCopyButton = (header: Header | null): boolean => {
  return header?.showCopyButton === true;
};

/**
 * Opens dialog to show full text with copy functionality
 */
const openTextPreview = (text: any, columnTitle: string, item: any) => {
  previewText.value = text === null || text === undefined ? '' : String(text);
  previewTitle.value = columnTitle;
  previewItem.value = item;
  textPreviewDialog.value = true;
};

/**
 * Copies text to clipboard
 */
const copyToClipboard = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    snackbarMessage.value = ui.t('textCopied');
    snackbar.value = true;
  } catch (err) {
    reportError('Failed to copy text:', err);
    // Fallback for older browsers
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      snackbarMessage.value = ui.t('textCopied');
      snackbar.value = true;
    } catch {
      snackbarMessage.value = ui.t('copyFailed');
      snackbar.value = true;
    }
  }
};

/**
 * Copies the complete record (all fields) to clipboard
 */
const copyCompleteRecord = async () => {
  if (!previewItem.value) return;

  try {
    // Format the complete record as JSON
    const recordText = JSON.stringify(previewItem.value, null, 2);
    await copyToClipboard(recordText);
  } catch (err) {
    reportError('Failed to copy record:', err);
    snackbarMessage.value = ui.t('recordCopyFailed');
    snackbar.value = true;
  }
};

/**
 * Applies currently edited filters and refetches from the first page.
 */
const applyFilter = () => {
  currentPage.value = 1; // Reset to first page when applying new filters
  debouncedFetchData();
  filterDialog.value = false;
};

/**
 * Clears filters and refetches from the first page.
 */
const resetFilter = () => {
  filterModel.value = {};
  filterOperatorModel.value = {}; // Clear operator selections too
  currentPage.value = 1;
  debouncedFetchData();
  filterDialog.value = false;
};

// Handle filter apply from custom filter component
/**
 * Receives filter data from a custom filter component and refetches.
 */
const handleFilterApply = (filterData: any) => {
  filterModel.value = filterData;
  currentPage.value = 1;
  fetchData(); // Use fetchData directly for immediate action when user clicks apply
  filterDialog.value = false;
};

watch(
  () => filterDialog.value,
  (isOpen) => {
    if (!isOpen) return;

    // Sync UI filter fields with applied filters
    filterModel.value = { ...filterModel.value };
    formHeaders.value.forEach((header) => {
      if (hasFilterOperators(header)) {
        const key = resolveHeaderKey(header);
        if (!filterOperatorModel.value[key]) {
          filterOperatorModel.value[key] = getDefaultFilterOperator(header);
        }
      }
    });
  }
);
</script>

<template>
  <!-- Page Title -->
  <div v-if="props.title" class="page-title">
    <h3 class="title-text">{{ props.title }}</h3>
  </div>
  <!-- Action Buttons OUTSIDE the table container -->
  <div class="action-buttons d-flex align-center mb-2" v-if="!props.inlineFilter || props.settings">
    <v-btn v-if="props.actions?.includes('create')" color="green" class="me-2" @click="openDialog()">{{ ui.t('create') }} ✅</v-btn>
    <v-btn v-if="props.actions?.includes('filter')" class="me-2" @click="filterDialog = true">{{ ui.t('filters') }} 🔍</v-btn>
    <v-btn v-if="props.actions?.includes('manual')" color="primary" class="me-2" @click="fetchData()">{{ ui.t('search') }} 🔍</v-btn>
    <v-btn v-if="props.showRefreshButton" @click="debouncedFetchData()" :loading="loading">{{ ui.t('refresh') }} 🔄</v-btn>
    <v-btn v-if="props.globalFetch" color="primary" class="me-2" @click="resetFilter()" :loading="loading">{{
      ui.t('globalSearch')
    }}</v-btn>
    <v-btn
      v-if="enableExport"
      color="primary"
      variant="tonal"
      class="me-2"
      @click="onExportClick"
      :loading="exportLoading"
      :disabled="loading"
    >
      <IconFileExport :size="18" class="me-1" />
      {{ ui.t('exportReport') }}</v-btn
    >

    <!-- Action Buttons for Selected Items -->
    <transition name="slide-left" appear>
      <div v-if="(props.bulkMode && hasValidSelection) || (props.enableGroupDelete && hasSelection)" class="selected-actions">
        <!-- Group Actions -->
        <v-btn v-if="props.enableGroupDelete" color="red" size="small" class="me-2" @click="openGroupDeleteDialog">
          <span class="me-1">🗑️</span>
          {{ ui.t('bulkDelete') }} ({{ selectedCount }})
        </v-btn>

        <!-- Individual Actions for Selected Items (only in bulk mode) -->
        <template v-if="props.bulkMode">
          <template v-for="item in validSelectedItems" :key="getUniqueValue(item)">
            <!-- CRUD Actions -->
            <v-btn v-if="props.actions?.includes('edit')" color="blue" size="small" class="me-2" @click="openDialog(item)">
              <span class="me-1">✏️</span>
              {{ ui.t('edit') }}
            </v-btn>

            <v-btn v-if="props.actions?.includes('delete')" color="red" size="small" class="me-2" @click="openDeleteDialog(item)">
              <span class="me-1">🗑️</span>
              {{ ui.t('delete') }}
            </v-btn>

            <v-btn v-if="props.actions?.includes('view')" color="purple" size="small" class="me-2" @click="goToRoute('view', item)">
              <span class="me-1">👁️</span>
              {{ ui.t('view') }}
            </v-btn>

            <!-- Route Actions -->
            <template v-for="(routePath, routeKey) in getRoutesForItem(item)" :key="routeKey">
              <v-btn color="primary" size="small" class="me-2" @click="goToRoute(routeKey, item)">
                <span class="me-1">➡️</span>
                {{ String(routeKey) }}
              </v-btn>
            </template>

            <!-- Download Actions -->
            <v-btn v-for="(value, key) in props.downloadLink" size="small" class="me-2" :key="key" @click="download(key, item)">
              <span class="me-1">⬇️</span>
              {{ key }}
            </v-btn>

            <!-- Custom Actions -->
            <template v-for="(action, index) in props.customActions" :key="action.title || index">
              <v-btn
                v-if="!action.condition || action.condition(item)"
                color="primary"
                size="small"
                class="me-2"
                @click="openCustomActionDialog(action, item)"
              >
                {{ action.title }}
              </v-btn>
            </template>

            <!-- Custom Buttons -->
            <template v-if="props.customButtonsFn">
              <v-btn
                v-for="button in props.customButtonsFn(item)"
                :key="button.label"
                :color="button.color || 'primary'"
                size="small"
                class="me-2"
                :disabled="button.disabled"
                @click="button.onClick(item)"
              >
                <span v-if="(button as any).icon" class="me-1">{{ (button as any).icon }}</span>
                {{ button.label }}
              </v-btn>
            </template>
            <template v-else>
              <v-btn
                v-for="button in props.customButtons"
                :key="button.label"
                :color="button.color || 'primary'"
                size="small"
                class="me-2"
                :disabled="button.disabled"
                @click="button.onClick(item)"
              >
                <span v-if="(button as any).icon" class="me-1">{{ (button as any).icon }}</span>
                {{ button.label }}
              </v-btn>
            </template>
          </template>
        </template>
      </div>
    </transition>
    <v-spacer />
    <v-menu v-if="props.settings" :close-on-content-click="false" location="bottom start">
      <template #activator="{ props: menuProps }">
        <v-btn v-bind="menuProps" class="data-table-settings-button" color="primary" variant="flat" :aria-label="ui.t('tableSettings')">
          <IconSettings :size="19" />
        </v-btn>
      </template>
      <v-card min-width="300" class="data-table-column-settings">
        <div class="data-table-column-settings__header">
          <div class="data-table-column-settings__icon"><IconSettings :size="18" /></div>
          <div>
            <strong>{{ ui.t('tableView') }}</strong>
            <span>{{ ui.t('tableViewDescription') }}</span>
          </div>
        </div>
        <v-divider />
        <v-card-text class="data-table-column-settings__section">
          <div class="data-table-column-settings__section-title">{{ ui.t('sort') }}</div>
          <v-select
            v-model="selectedSortKey"
            :items="sortableHeaders"
            item-title="title"
            item-value="key"
            :label="ui.t('sortBy')"
            clearable
            density="compact"
            variant="outlined"
            hide-details
            class="data-table-column-settings__select"
          />
          <v-btn-toggle
            v-if="selectedSortKey"
            v-model="selectedSortOrder"
            color="primary"
            mandatory
            divided
            class="data-table-column-settings__order mt-3 w-100"
          >
            <v-btn value="asc" class="flex-1">{{ ui.t('ascending') }}</v-btn>
            <v-btn value="desc" class="flex-1">{{ ui.t('descending') }}</v-btn>
          </v-btn-toggle>
          <div class="data-table-column-settings__section-title data-table-column-settings__page-size-title">{{ ui.t('rowsPerPage') }}</div>
          <v-select
            :model-value="itemsPerPage"
            :items="pageSizeOptions"
            :label="ui.t('requestPageSize')"
            density="compact"
            variant="outlined"
            hide-details
            class="data-table-column-settings__select"
            @update:model-value="setItemsPerPage"
          />
        </v-card-text>
        <v-divider />
        <div class="data-table-column-settings__columns-title">
          <span>{{ ui.t('visibleColumns') }}</span>
          <small>{{ visibleDataColumnKeys.length }} / {{ configurableHeaders.length }}</small>
        </div>
        <v-list density="compact" max-height="260" class="data-table-column-settings__list overflow-y-auto">
          <v-list-item
            v-for="header in configurableHeaders"
            :key="header.key"
            :title="header.title"
            class="data-table-column-settings__item"
          >
            <template #prepend>
              <v-checkbox-btn
                :model-value="isColumnVisible(header.key)"
                :aria-label="`${ui.t('visibleColumns')}: ${header.title}`"
                @update:model-value="setColumnVisible(header.key, Boolean($event))"
              />
            </template>
          </v-list-item>
        </v-list>
      </v-card>
    </v-menu>
  </div>
  <!-- Inline Filter Section -->
  <v-card v-if="props.inlineFilter && formHeaders.length > 0" class="mb-2 pa-2 lookup-inline-filter" elevation="1">
    <!-- همیشه از headers استفاده می‌کنه، بدون شرط filterComponent -->
    <v-container>
      <v-row>
        <DataTableFilterFields
          v-model:filter-model="filterModel"
          v-model:filter-operator-model="filterOperatorModel"
          :headers="formHeaders"
          :has-filter-operators="hasFilterOperators"
          :get-header-filter-operators="getHeaderFilterOperators"
        />
        <v-col cols="12" md="12" class="inlineCustomAction">
          <slot
            name="inline-filter-actions"
            :apply-filter="applyFilter"
            :reset-filter="resetFilter"
            :has-active-filters="hasActiveInlineFilters"
            :filter-model="filterModel"
          />
        </v-col>
      </v-row>
    </v-container>
  </v-card>
  <!-- Selection Actions -->
  <div v-if="props.selectable && hasSelection" class="selection-actions mb-2">
    <v-chip color="primary" class="me-2"> {{ selectedCount }} {{ ui.t('items') }} </v-chip>
    <v-btn color="error" size="small" class="me-2" @click="clearSelection">{{ ui.t('clearSelection') }}</v-btn>
  </div>
  <!-- Data Table Container (fills parent height) -->
  <div
    class="data-table-container"
    v-bind="$attrs"
    role="region"
    :aria-label="props.title || ui.t('dataTable')"
    :aria-busy="loading || isLoadingMore"
    :aria-live="loading || isLoadingMore ? 'polite' : 'off'"
    @scroll.passive="handleScroll"
  >
    <UiErrorState
      v-if="error"
      class="data-table-error"
      :class="{ 'data-table-error--empty': !items.length }"
      :description="error"
      :variant="items.length ? 'compact' : 'full'"
      @retry="fetchData()"
    />
    <template v-if="loading && !isLoadingMore">
      <div class="skeleton-container" :style="{ height: `${props.height}px` }">
        <v-skeleton-loader type="table" :loading="loading" class="mx-auto" max-width="100%" :boilerplate="false" />
      </div>
    </template>
    <template v-else-if="!error || items.length > 0">
      <!-- Grouped Table Structure -->
      <div v-if="props.groupBy && groupedItems.length > 0" class="grouped-table">
        <!-- Group Controls -->
        <div class="group-controls mb-3">
          <v-btn size="small" color="primary" @click="expandAllGroups" class="me-2">{{ ui.t('expandAll') }}</v-btn>
          <v-btn size="small" color="secondary" @click="collapseAllGroups" class="me-2">{{ ui.t('collapseAll') }}</v-btn>
        </div>

        <!-- Single Scrollable Container for All Groups -->
        <div class="groups-scroll-container" :style="{ height: `${props.height - 120}px` }">
          <div class="groups-container">
            <div v-for="group in groupedItems" :key="group.groupKey" class="group-section">
              <!-- Group Header -->
              <div
                class="group-header"
                role="button"
                tabindex="0"
                @click.stop="toggleGroup(group.groupKey)"
                @mousedown.stop
                @keydown.enter.prevent="toggleGroup(group.groupKey)"
                @keydown.space.prevent="toggleGroup(group.groupKey)"
                :aria-expanded="group.isExpanded ? 'true' : 'false'"
                :aria-label="ui.t(group.isExpanded ? 'collapseGroup' : 'expandGroup', { group: group.groupLabel })"
                :aria-controls="`group-panel-${group.groupKey}`"
                :id="`group-header-${group.groupKey}`"
                :class="{ expanded: group.isExpanded }"
              >
                <IconChevronDown v-if="group.isExpanded" class="me-2 chevron-icon" />
                <IconChevronRight v-else class="me-2 chevron-icon" />
                <span class="group-label">{{ group.groupLabel }}</span>
                <v-chip size="small" color="darkprimary" class="ms-auto">{{ group.count }}</v-chip>
              </div>

              <!-- Group Items -->
              <transition name="group-expand" appear>
                <div
                  v-if="group.isExpanded"
                  class="group-items"
                  :id="`group-panel-${group.groupKey}`"
                  :aria-labelledby="`group-header-${group.groupKey}`"
                  role="region"
                >
                  <v-data-table
                    :headers="groupedHeaders"
                    :items="group.items"
                    v-model:sort-by="tableSortBy"
                    :items-per-page="props.showPagination ? itemsPerPage : -1"
                    hide-default-footer
                    class="elevation-1 group-table"
                    :no-data-text="ui.t('noRecords')"
                    hover
                    :height="'auto'"
                    density="compact"
                  >
                    <!-- Custom Header for Selection -->
                    <template v-slot:[`header.selection`]>
                      <v-checkbox
                        v-if="props.selectable && props.multiSelect"
                        :model-value="selectAll"
                        @update:model-value="toggleSelectAll"
                        :indeterminate="selectedCount > 0 && selectedCount < items.length"
                        hide-details
                        density="compact"
                        :aria-label="ui.t('selectAllRows')"
                      />
                    </template>
                    <template v-slot:item="{ item, columns, index }">
                      <tr
                        :style="{
                          background:
                            isSelected(item) && props.bulkMode
                              ? 'rgb(var(--v-theme-primary200))'
                              : index % 2 === 0
                                ? 'rgb(var(--v-theme-surface))'
                                : 'rgb(var(--v-theme-lightprimary))',
                          cursor: props.bulkMode && props.selectable ? 'pointer' : 'default'
                        }"
                        :tabindex="props.selectable ? 0 : -1"
                        @keydown.enter.prevent="props.selectable && toggleSelection(item)"
                        @click="props.bulkMode && props.selectable && selectSingleItem(item)"
                      >
                        <td
                          v-for="column in columns"
                          :key="column.key || 'unknown'"
                          :style="{
                            ...getColumnStyle(column, item),
                            ...(column.width
                              ? { width: column.width + 'px', minWidth: column.width + 'px', maxWidth: column.width + 'px' }
                              : {})
                          }"
                        >
                          <!-- Selection Checkbox/Radio -->
                          <template v-if="column.key === 'selection'">
                            <v-radio
                              v-if="props.bulkMode && !props.multiSelect"
                              :model-value="radioGroupValue"
                              :value="getUniqueValue(item)"
                              @click.stop="selectSingleItem(item)"
                              :disabled="!props.selectable"
                              hide-details
                              density="compact"
                              :aria-label="ui.t('selectRow', { id: getUniqueValue(item) })"
                            />
                            <v-checkbox
                              v-else
                              :model-value="isSelected(item)"
                              @update:model-value="toggleSelection(item)"
                              :disabled="!props.selectable"
                              hide-details
                              density="compact"
                              :aria-label="ui.t('selectRow', { id: getUniqueValue(item) })"
                            />
                          </template>
                          <template v-if="column.key === 'actions' && hasAnyActions">
                            <v-btn v-if="props.actions?.includes('edit')" color="blue" size="small" class="mr-2" @click="openDialog(item)">
                              {{ ui.t('edit') }}
                            </v-btn>
                            <v-btn
                              v-if="props.actions?.includes('delete')"
                              color="red"
                              size="small"
                              class="mr-2"
                              @click="openDeleteDialog(item)"
                              >{{ ui.t('delete') }}
                            </v-btn>
                            <v-btn
                              v-if="props.actions?.includes('view')"
                              color="purple"
                              size="small"
                              class="mr-2"
                              @click="goToRoute('view', item)"
                              >{{ ui.t('view') }}
                            </v-btn>
                            <template v-for="(routePath, routeKey) in getRoutesForItem(item)" :key="routeKey">
                              <v-btn color="indigo" size="small" class="mr-2" @click="goToRoute(routeKey, item)">
                                {{ routeKey.toUpperCase() }}
                              </v-btn>
                            </template>
                            <v-btn
                              v-for="(value, key) in props.downloadLink"
                              size="small"
                              class="mr-2"
                              :key="key"
                              @click="download(key, item)"
                            >
                              {{ key }} ⬇️
                            </v-btn>
                            <template v-for="(action, index) in props.customActions" :key="action.title || index">
                              <v-btn
                                v-if="!action.condition || action.condition(item)"
                                color="primary"
                                size="small"
                                class="mr-2"
                                @click="openCustomActionDialog(action, item)"
                              >
                                {{ action.title }}
                              </v-btn>
                            </template>
                            <template v-if="props.customButtonsFn">
                              <v-btn
                                v-for="button in props.customButtonsFn(item)"
                                :key="button.label"
                                :color="button.color || 'primary'"
                                size="small"
                                class="mr-2"
                                :disabled="button.disabled"
                                @click="button.onClick(item)"
                              >
                                {{ button.label }}
                              </v-btn>
                            </template>
                            <template v-else>
                              <v-btn
                                v-for="button in props.customButtons"
                                :key="button.label"
                                :color="button.color || 'primary'"
                                size="small"
                                class="mr-2"
                                :disabled="button.disabled"
                                @click="button.onClick(item)"
                              >
                                {{ button.label }}
                              </v-btn>
                            </template>
                          </template>
                          <template v-else>
                            <div class="d-flex align-center ga-1">
                              <v-tooltip
                                v-if="
                                  shouldTruncate(
                                    getTranslatedValue(getNestedValue(item, column.key || ''), column, item),
                                    getHeaderForColumn(column.key || '')
                                  )
                                "
                                :text="
                                  getCellTooltipText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item), column) ?? ''
                                "
                                :disabled="
                                  !getCellTooltipText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item), column)
                                "
                                content-class="data-table-cell-tooltip"
                              >
                                <template #activator="{ props: tooltipProps }">
                                  <span
                                    v-bind="tooltipProps"
                                    class="truncated-text data-table-preview-link"
                                    @click.stop="
                                      openTextPreview(
                                        getTranslatedValue(getNestedValue(item, column.key || ''), column, item),
                                        (column.title || column.key || '') as string,
                                        item
                                      )
                                    "
                                  >
                                    {{ truncateText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item)) }}
                                  </span>
                                </template>
                              </v-tooltip>
                              <v-tooltip
                                v-else
                                :text="
                                  getCellTooltipText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item), column) ?? ''
                                "
                                :disabled="
                                  !getCellTooltipText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item), column)
                                "
                                content-class="data-table-cell-tooltip"
                              >
                                <template #activator="{ props: tooltipProps }">
                                  <span
                                    v-bind="tooltipProps"
                                    @click.stop="
                                      shouldShowCopyButton(getHeaderForColumn(column.key || '')) &&
                                      openTextPreview(
                                        getTranslatedValue(getNestedValue(item, column.key || ''), column, item),
                                        (column.title || column.key || '') as string,
                                        item
                                      )
                                    "
                                    class="data-table-preview-text"
                                    :class="{ 'data-table-preview-clickable': shouldShowCopyButton(getHeaderForColumn(column.key || '')) }"
                                  >
                                    {{ getTranslatedValue(getNestedValue(item, column.key || ''), column, item) }}
                                  </span>
                                </template>
                              </v-tooltip>
                              <v-btn
                                v-if="shouldShowCopyButton(getHeaderForColumn(column.key || ''))"
                                icon
                                size="x-small"
                                variant="text"
                                color="primary"
                                @click.stop="
                                  openTextPreview(
                                    getTranslatedValue(getNestedValue(item, column.key || ''), column, item),
                                    (column.title || column.key || '') as string,
                                    item
                                  )
                                "
                                class="data-table-copy-button"
                                :aria-label="ui.t('copyField', { field: (column.title || column.key || '') as string })"
                              >
                                <IconCopy :size="16" />
                              </v-btn>
                            </div>
                          </template>
                        </td>
                      </tr>
                    </template>
                  </v-data-table>
                </div>
              </transition>
            </div>
          </div>
        </div>
      </div>
      <!-- Mobile card structure. The desktop table remains the default from md and up. -->
      <div v-if="mobileCardsEnabled" class="mobile-card-list" role="list">
        <v-card
          v-for="item in items"
          :key="getUniqueValue(item)"
          class="mobile-data-card"
          :class="{ 'mobile-data-card--selected': isSelected(item) }"
          variant="outlined"
          role="listitem"
          @click="props.bulkMode && props.selectable && selectSingleItem(item)"
        >
          <div class="mobile-data-card__header">
            <div class="mobile-data-card__heading">
              <span class="mobile-data-card__eyebrow">{{ mobileTitleHeader?.title }}</span>
              <strong>
                {{
                  mobileTitleHeader
                    ? getTranslatedValue(getNestedValue(item, mobileTitleHeader.key), mobileTitleHeader, item)
                    : getUniqueValue(item)
                }}
              </strong>
            </div>
            <v-checkbox-btn
              v-if="props.selectable && !props.bulkMode"
              :model-value="isSelected(item)"
              density="compact"
              :aria-label="ui.t('selectRow', { id: getUniqueValue(item) })"
              @click.stop
              @update:model-value="toggleSelection(item)"
            />
            <v-radio
              v-else-if="props.selectable"
              :model-value="radioGroupValue"
              :value="getUniqueValue(item)"
              density="compact"
              hide-details
              :aria-label="ui.t('selectRow', { id: getUniqueValue(item) })"
              @click.stop="selectSingleItem(item)"
            />
          </div>

          <div class="mobile-data-card__summary">
            <div v-for="header in mobileDisplaySummaryHeaders" :key="header.key" class="mobile-data-card__field">
              <span>{{ header.title }}</span>
              <b :style="getColumnStyle(header, item)">
                {{ getTranslatedValue(getNestedValue(item, header.key), header, item) ?? '—' }}
              </b>
            </div>
          </div>

          <v-expand-transition>
            <div v-if="isMobileCardExpanded(item)" class="mobile-data-card__details">
              <div v-for="header in mobileDetailHeaders" :key="header.key" class="mobile-data-card__detail-row">
                <span>{{ header.title }}</span>
                <b :style="getColumnStyle(header, item)">
                  {{ getTranslatedValue(getNestedValue(item, header.key), header, item) ?? '—' }}
                </b>
              </div>
            </div>
          </v-expand-transition>

          <div class="mobile-data-card__footer">
            <v-btn
              v-if="mobileDetailHeaders.length"
              variant="text"
              color="primary"
              size="small"
              class="mobile-data-card__details-button"
              @click.stop="toggleMobileCard(item)"
            >
              {{ isMobileCardExpanded(item) ? ui.t('close') : ui.t('more') }}
              <IconChevronDown :size="18" :class="{ 'mobile-data-card__chevron--open': isMobileCardExpanded(item) }" />
            </v-btn>

            <div v-if="hasAnyActions" class="mobile-data-card__actions" @click.stop>
              <v-btn v-if="props.actions?.includes('edit')" color="blue" size="small" @click="openDialog(item)">{{ ui.t('edit') }}</v-btn>
              <v-btn v-if="props.actions?.includes('delete')" color="red" size="small" @click="openDeleteDialog(item)">{{
                ui.t('delete')
              }}</v-btn>
              <v-btn v-if="props.actions?.includes('view')" color="purple" size="small" @click="goToRoute('view', item)">{{
                ui.t('view')
              }}</v-btn>
              <v-btn
                v-for="(_routePath, routeKey) in getRoutesForItem(item)"
                :key="routeKey"
                color="primary"
                size="small"
                @click="goToRoute(routeKey, item)"
              >
                {{ String(routeKey) }}
              </v-btn>
              <v-btn v-for="(_value, key) in props.downloadLink" :key="key" size="small" @click="download(key, item)">{{ key }}</v-btn>
              <template v-for="(action, index) in props.customActions" :key="action.title || index">
                <v-btn
                  v-if="!action.condition || action.condition(item)"
                  color="primary"
                  size="small"
                  @click="openCustomActionDialog(action, item)"
                >
                  {{ action.title }}
                </v-btn>
              </template>
              <template v-if="props.customButtonsFn">
                <v-btn
                  v-for="button in props.customButtonsFn(item)"
                  :key="button.label"
                  :color="button.color || 'primary'"
                  size="small"
                  :disabled="button.disabled"
                  @click="button.onClick(item)"
                >
                  {{ button.label }}
                </v-btn>
              </template>
              <template v-else>
                <v-btn
                  v-for="button in props.customButtons"
                  :key="button.label"
                  :color="button.color || 'primary'"
                  size="small"
                  :disabled="button.disabled"
                  @click="button.onClick(item)"
                >
                  {{ button.label }}
                </v-btn>
              </template>
            </div>
          </div>
        </v-card>

        <div v-if="items.length === 0" class="mobile-data-card__empty">{{ ui.t('noRecords') }}</div>
      </div>

      <!-- Regular Table Structure (when not grouped) -->
      <v-data-table
        v-if="!props.groupBy"
        :headers="normalHeaders"
        :items="items"
        v-model:sort-by="tableSortBy"
        :items-per-page="props.showPagination ? itemsPerPage : -1"
        hide-default-footer
        :class="['elevation-1', 'desktop-data-table', { 'bulk-select-table': props.multiSelect }]"
        :no-data-text="ui.t('noRecords')"
        hover
        :height="props.height"
        density="compact"
      >
        <!-- Custom Header for Selection -->
        <template v-slot:[`header.selection`]>
          <v-checkbox
            v-if="props.selectable && props.multiSelect"
            :model-value="selectAll"
            @update:model-value="toggleSelectAll"
            :indeterminate="selectedCount > 0 && selectedCount < items.length"
            hide-details
            density="compact"
            :aria-label="ui.t('selectAllRows')"
          />
        </template>
        <template v-slot:item="{ item, columns, index }">
          <tr
            :class="[
              'data-row',
              props.bulkMode && props.selectable ? 'is-selectable' : '',
              isSelected(item) && props.bulkMode ? 'is-selected' : '',
              index % 2 === 0 ? 'row-even' : 'row-odd'
            ]"
            :tabindex="props.selectable ? 0 : -1"
            @keydown.enter.prevent="props.selectable && toggleSelection(item)"
            @click="props.bulkMode && props.selectable && selectSingleItem(item)"
          >
            <td
              v-for="column in columns"
              :key="column.key || 'unknown'"
              :style="{
                ...getColumnStyle(column, item),
                ...(column.width ? { width: column.width + 'px', minWidth: column.width + 'px', maxWidth: column.width + 'px' } : {})
              }"
            >
              <!-- Selection Checkbox/Radio -->
              <template v-if="column.key === 'selection'">
                <v-radio
                  v-if="props.bulkMode && !props.multiSelect"
                  :model-value="radioGroupValue"
                  :value="getUniqueValue(item)"
                  @click.stop="selectSingleItem(item)"
                  :disabled="!props.selectable"
                  hide-details
                  density="compact"
                  :aria-label="ui.t('selectRow', { id: getUniqueValue(item) })"
                />
                <v-checkbox
                  v-else
                  :model-value="isSelected(item)"
                  @update:model-value="toggleSelection(item)"
                  :disabled="!props.selectable"
                  hide-details
                  density="compact"
                  :aria-label="ui.t('selectRow', { id: getUniqueValue(item) })"
                />
              </template>
              <template v-if="column.key === 'actions' && hasAnyActions">
                <v-btn v-if="props.actions?.includes('edit')" color="blue" size="small" class="mr-2" @click="openDialog(item)">
                  {{ ui.t('edit') }}
                </v-btn>
                <v-btn v-if="props.actions?.includes('delete')" color="red" size="small" class="mr-2" @click="openDeleteDialog(item)"
                  >{{ ui.t('delete') }}
                </v-btn>
                <v-btn v-if="props.actions?.includes('view')" color="purple" size="small" class="mr-2" @click="goToRoute('view', item)"
                  >{{ ui.t('view') }}
                </v-btn>
                <template v-for="(routePath, routeKey) in getRoutesForItem(item)" :key="routeKey">
                  <v-btn color="indigo" size="small" class="mr-2" @click="goToRoute(routeKey, item)">
                    {{ routeKey.toUpperCase() }}
                  </v-btn>
                </template>
                <v-btn v-for="(value, key) in props.downloadLink" size="small" class="mr-2" :key="key" @click="download(key, item)">
                  {{ key }} ⬇️
                </v-btn>
                <template v-for="(action, index) in props.customActions" :key="action.title || index">
                  <v-btn
                    v-if="!action.condition || action.condition(item)"
                    color="primary"
                    size="small"
                    class="mr-2"
                    @click="openCustomActionDialog(action, item)"
                  >
                    {{ action.title }}
                  </v-btn>
                </template>
                <template v-if="props.customButtonsFn">
                  <v-btn
                    v-for="button in props.customButtonsFn(item)"
                    :key="button.label"
                    :color="button.color || 'primary'"
                    size="small"
                    class="mr-2"
                    :disabled="button.disabled"
                    @click="button.onClick(item)"
                  >
                    {{ button.label }}
                  </v-btn>
                </template>
                <template v-else>
                  <v-btn
                    v-for="button in props.customButtons"
                    :key="button.label"
                    :color="button.color || 'primary'"
                    size="small"
                    class="mr-2"
                    :disabled="button.disabled"
                    @click="button.onClick(item)"
                  >
                    {{ button.label }}
                  </v-btn>
                </template>
              </template>
              <template v-else>
                <div class="d-flex align-center ga-1">
                  <v-tooltip
                    v-if="
                      shouldTruncate(
                        getTranslatedValue(getNestedValue(item, column.key || ''), column, item),
                        getHeaderForColumn(column.key || '')
                      )
                    "
                    :text="getCellTooltipText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item), column) ?? ''"
                    :disabled="!getCellTooltipText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item), column)"
                    content-class="data-table-cell-tooltip"
                  >
                    <template #activator="{ props: tooltipProps }">
                      <span
                        v-bind="tooltipProps"
                        class="truncated-text data-table-preview-link"
                        @click.stop="
                          openTextPreview(
                            getTranslatedValue(getNestedValue(item, column.key || ''), column, item),
                            (column.title || column.key || '') as string,
                            item
                          )
                        "
                      >
                        {{ truncateText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item)) }}
                      </span>
                    </template>
                  </v-tooltip>
                  <v-tooltip
                    v-else
                    :text="getCellTooltipText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item), column) ?? ''"
                    :disabled="!getCellTooltipText(getTranslatedValue(getNestedValue(item, column.key || ''), column, item), column)"
                    content-class="data-table-cell-tooltip"
                  >
                    <template #activator="{ props: tooltipProps }">
                      <span
                        v-bind="tooltipProps"
                        @click.stop="
                          shouldShowCopyButton(getHeaderForColumn(column.key || '')) &&
                          openTextPreview(
                            getTranslatedValue(getNestedValue(item, column.key || ''), column, item),
                            (column.title || column.key || '') as string,
                            item
                          )
                        "
                        class="data-table-preview-text"
                        :class="{ 'data-table-preview-clickable': shouldShowCopyButton(getHeaderForColumn(column.key || '')) }"
                      >
                        {{ getTranslatedValue(getNestedValue(item, column.key || ''), column, item) }}
                      </span>
                    </template>
                  </v-tooltip>
                  <v-btn
                    v-if="shouldShowCopyButton(getHeaderForColumn(column.key || ''))"
                    icon
                    size="x-small"
                    variant="text"
                    color="primary"
                    @click.stop="
                      openTextPreview(
                        getTranslatedValue(getNestedValue(item, column.key || ''), column, item),
                        (column.title || column.key || '') as string,
                        item
                      )
                    "
                    class="data-table-copy-button"
                    :aria-label="ui.t('copyField', { field: (column.title || column.key || '') as string })"
                  >
                    <IconCopy :size="16" />
                  </v-btn>
                </div>
              </template>
            </td>
          </tr>
        </template>
      </v-data-table>

      <!-- Loading indicator for infinite scroll -->
      <div v-if="isLoadingMore" class="d-flex justify-center align-center pa-4">
        <v-progress-circular indeterminate color="primary"></v-progress-circular>
      </div>
    </template>

    <!-- Custom Pagination always visible at the bottom -->
    <div v-if="props.showPagination" class="pagination-wrapper">
      <div class="d-flex justify-space-between align-center pa-3">
        <div class="text-subtitle-3">
          {{ totalSize === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1 }}–{{ Math.min(currentPage * itemsPerPage, totalSize) }} /
          {{ totalSize }} {{ ui.t('records') }}
        </div>
        <v-pagination v-model="currentPage" :length="totalPages" :total-visible="5" size="small" @update:model-value="handlePageChange" />
      </div>
    </div>
  </div>

  <v-dialog v-model="dialog" max-width="1400" :persistent="props.formSubmitting" :aria-label="ui.t('rowEditorDialog')">
    <v-card>
      <v-card-title>{{ isEditing ? ui.t('editTitle') : ui.t('createTitle') }}</v-card-title>
      <v-card-text>
        <v-container>
          <component
            v-if="props.formComponent"
            :is="props.formComponent"
            v-model="formModel"
            v-bind="props.formProps"
            @submit="props.formOwnsSubmit && emit('form-submit', $event)"
          />
          <AppForm v-else>
            <FormSection id="table-editor" :title="isEditing ? ui.t('editTitle') : ui.t('createTitle')">
              <v-row>
                <v-col
                  v-for="header in formHeaders"
                  :key="resolveHeaderKey(header)"
                  :cols="header.cols ? (typeof header.cols === 'number' ? header.cols : Number(header.cols)) : 4"
                  :md="header.cols ? (typeof header.cols === 'number' ? header.cols : Number(header.cols)) : 4"
                >
                  <template v-if="!header.hidden">
                    <ShamsiDatePicker
                      v-if="isDateHeader(header)"
                      v-model="formModel[resolveHeaderKey(header)]"
                      :label="resolveHeaderTitle(header)"
                      :disabled="isHeaderDisabled(header)"
                      :mode="header.dateMode || 'single'"
                    />
                    <v-autocomplete
                      v-else-if="hasAutocomplete(header)"
                      v-model="formModel[resolveHeaderKey(header)]"
                      :label="resolveHeaderTitle(header)"
                      :items="resolveAutocompleteItems(header, formModel.value)"
                      :item-title="resolveAutocompleteItemTitle(header)"
                      :item-value="resolveAutocompleteItemValue(header)"
                      :return-object="resolveAutocompleteReturnObject(header)"
                      :multiple="resolveAutocompleteMultiple(header)"
                      :chips="resolveAutocompleteMultiple(header)"
                      :closable-chips="resolveAutocompleteMultiple(header)"
                      :disabled="isHeaderDisabled(header)"
                      clearable
                      variant="outlined"
                      attach
                      :menu-props="{ zIndex: 20000 }"
                    />
                    <MoneyInput
                      v-else-if="isMoneyHeader(header)"
                      v-model="formModel[resolveHeaderKey(header)] as number"
                      :label="resolveHeaderTitle(header)"
                      :disabled="isHeaderDisabled(header)"
                    />
                    <v-textarea
                      v-else-if="isTextareaHeader(header)"
                      v-model="formModel[resolveHeaderKey(header)]"
                      :label="resolveHeaderTitle(header)"
                      variant="outlined"
                      :disabled="isHeaderDisabled(header)"
                      :dir="(header as Header).dir"
                      auto-grow
                      rows="3"
                    />
                    <ToggleSwitch
                      v-else-if="isToggleHeader(header)"
                      v-model="formModel[resolveHeaderKey(header)]"
                      :label="resolveHeaderTitle(header)"
                      type="boolean"
                      activeColor="#3bd32a"
                      inactiveColor="#d32a2a"
                      :options="[
                        { value: 'true', label: ui.t('yes'), icon: IconCheck },
                        { value: 'false', label: ui.t('no'), icon: IconSquareX }
                      ]"
                    />
                    <v-text-field
                      v-else
                      v-model="formModel[resolveHeaderKey(header)]"
                      :label="resolveHeaderTitle(header)"
                      variant="outlined"
                      :disabled="isHeaderDisabled(header)"
                      :type="getFieldInputType(header)"
                      :dir="(header as Header).dir"
                    />
                  </template>
                </v-col>
              </v-row>
            </FormSection>
            <template #actions><span hidden aria-hidden="true"></span></template>
          </AppForm>
        </v-container>
      </v-card-text>
      <v-card-actions>
        <v-btn variant="tonal" color="error" :disabled="props.formSubmitting" @click="dialog = false">{{ ui.t('cancel') }}</v-btn>
        <v-btn v-if="!props.formOwnsSubmit || !props.formComponent" color="primary" @click="saveItem">{{
          isEditing ? ui.t('save') : ui.t('create')
        }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="deleteDialog" max-width="400" :aria-label="ui.t('deleteRowDialog')">
    <v-card>
      <v-card-title>{{ ui.t('deleteItemTitle') }}</v-card-title>
      <v-card-text>{{ ui.t('deleteItemDescription') }}</v-card-text>
      <v-card-actions>
        <v-btn color="grey" @click="deleteDialog = false">{{ ui.t('cancel') }}</v-btn>
        <v-btn color="red" @click="deleteItem(String(itemToDelete ? getUniqueValue(itemToDelete) : ''))">{{ ui.t('delete') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Group Delete Confirmation Dialog -->
  <v-dialog v-model="groupDeleteDialog" max-width="500" :aria-label="ui.t('bulkDeleteDialog')">
    <v-card>
      <v-card-title class="text-h6">
        <v-icon color="red" class="me-2">🗑️</v-icon>
        {{ ui.t('bulkDelete') }}
      </v-card-title>
      <v-card-text>
        <p>
          {{ ui.t('deleteSelectedDescription', { count: selectedCount }) }}
        </p>
        <v-alert type="warning" variant="tonal" class="mt-3">{{ ui.t('irreversibleAction') }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn color="grey" @click="groupDeleteDialog = false">{{ ui.t('cancel') }}</v-btn>
        <v-btn color="red" @click="deleteGroupItems" :loading="loading">{{ ui.t('delete') }} {{ selectedCount }} {{ ui.t('items') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <v-dialog v-model="customActionDialog" max-width="1300">
    <v-card>
      <v-card-title>
        {{ props.customActions?.find((a) => a.component === customActionComponent)?.title || '' }}
      </v-card-title>
      <v-card-text>
        <component v-if="customActionComponent" :is="customActionComponent" :item="customActionItem" @close="customActionDialog = false" />
      </v-card-text>
    </v-card>
  </v-dialog>
  <!-- Filter Dialog -->
  <v-dialog v-model="filterDialog" max-width="1600" content-class="white-list-filter-dialog">
    <v-card>
      <v-card-title class="d-flex align-center justify-space-between">
        <span>{{ ui.t('filters') }}</span>
        <v-btn icon="mdi-close" variant="text" size="small" :aria-label="ui.t('close')" @click="filterDialog = false" />
      </v-card-title>
      <v-card-text>
        <component
          v-if="props.filterComponent"
          :is="props.filterComponent"
          :model-value="filterModel"
          @update:modelValue="filterModel = $event"
          @apply="handleFilterApply"
        />
        <template v-else>
          <v-container>
            <v-row>
              <v-col
                v-for="header in formHeaders"
                :key="resolveHeaderKey(header)"
                :cols="header.cols ? (typeof header.cols === 'number' ? header.cols : Number(header.cols)) : 4"
                :md="header.cols ? (typeof header.cols === 'number' ? header.cols : Number(header.cols)) : 4"
              >
                <template v-if="!header.hidden">
                  <!-- Operator selector for Java-style filters (only if header has filterOperators configured) -->
                  <v-select
                    v-if="hasFilterOperators(header)"
                    v-model="filterOperatorModel[resolveHeaderKey(header)]"
                    :items="getHeaderFilterOperators(header)"
                    item-title="label"
                    item-value="value"
                    density="compact"
                    variant="underlined"
                    hide-details
                    class="mb-1"
                    :menu-props="{ zIndex: 20000 }"
                  />
                  <ShamsiDatePicker
                    v-if="isDateHeader(header)"
                    v-model="filterModel[resolveHeaderKey(header)]"
                    :label="resolveHeaderTitle(header)"
                    :disabled="isHeaderDisabled(header)"
                    :mode="header.dateMode || 'single'"
                  />
                  <v-autocomplete
                    v-else-if="hasAutocomplete(header)"
                    v-model="filterModel[resolveHeaderKey(header)]"
                    :label="resolveHeaderTitle(header)"
                    :items="resolveAutocompleteItems(header, filterModel.value)"
                    :item-title="resolveAutocompleteItemTitle(header)"
                    :item-value="resolveAutocompleteItemValue(header)"
                    :return-object="resolveAutocompleteReturnObject(header)"
                    :multiple="resolveAutocompleteMultiple(header)"
                    :chips="resolveAutocompleteMultiple(header)"
                    :closable-chips="resolveAutocompleteMultiple(header)"
                    :disabled="isHeaderDisabled(header)"
                    clearable
                    variant="outlined"
                    :menu-props="{ zIndex: 20000 }"
                  />
                  <MoneyInput
                    v-else-if="isMoneyHeader(header)"
                    v-model="filterModel[resolveHeaderKey(header)] as number"
                    :label="resolveHeaderTitle(header)"
                    :disabled="isHeaderDisabled(header)"
                    :empty-value="null"
                  />
                  <v-textarea
                    v-else-if="isTextareaHeader(header)"
                    v-model="filterModel[resolveHeaderKey(header)]"
                    :label="resolveHeaderTitle(header)"
                    variant="outlined"
                    :disabled="isHeaderDisabled(header)"
                    :dir="(header as Header).dir"
                    auto-grow
                    rows="3"
                  />
                  <ToggleSwitch
                    v-else-if="isToggleHeader(header)"
                    v-model="filterModel[resolveHeaderKey(header)]"
                    :label="resolveHeaderTitle(header)"
                    type="boolean"
                    activeColor="#3bd32a"
                    inactiveColor="#d32a2a"
                    :options="[
                      { value: 'true', label: ui.t('yes'), icon: IconCheck },
                      { value: 'false', label: ui.t('no'), icon: IconSquareX }
                    ]"
                  />
                  <v-text-field
                    v-else
                    v-model="filterModel[resolveHeaderKey(header)]"
                    :label="resolveHeaderTitle(header)"
                    variant="outlined"
                    :disabled="isHeaderDisabled(header)"
                    :type="getFieldInputType(header)"
                    :dir="(header as Header).dir"
                  />
                </template>
              </v-col>
            </v-row>
          </v-container>
        </template>
      </v-card-text>
      <v-card-actions v-if="!props.filterComponent">
        <v-spacer></v-spacer>
        <v-btn color="grey" variant="tonal" @click="resetFilter">{{ ui.t('resetFilters') }}</v-btn>
        <v-btn color="primary" @click="applyFilter">{{ ui.t('applyFilters') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Text Preview Dialog -->
  <v-dialog v-model="textPreviewDialog" max-width="800">
    <v-card>
      <v-card-title class="d-flex justify-space-between align-center">
        <span>{{ previewTitle }}</span>
        <v-btn icon variant="text" @click="textPreviewDialog = false">
          <IconX :size="20" />
        </v-btn>
      </v-card-title>
      <v-card-text>
        <v-textarea :model-value="previewText" readonly auto-grow variant="outlined" rows="10" class="mb-4"></v-textarea>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn color="primary" @click="copyToClipboard(previewText)">
          <IconCopy :size="18" class="me-1" />
          {{ ui.t('copyText') }}
        </v-btn>
        <v-btn color="success" @click="copyCompleteRecord">
          <IconCopy :size="18" class="me-1" />
          {{ ui.t('copyRecord') }}
        </v-btn>
        <v-btn color="grey" @click="textPreviewDialog = false">{{ ui.t('closeDialog') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Snackbar for messages -->
  <v-snackbar v-if="snackbar" v-model="snackbar" :timeout="3000" location="top">
    {{ snackbarMessage }}
    <template v-slot:actions>
      <v-btn color="white" variant="text" @click="snackbar = false">{{ ui.t('closeDialog') }}</v-btn>
    </template>
  </v-snackbar>
</template>
<style lang="scss" src="@/components/shared/data-table-v2/CustomDataTableV2.scss"></style>
