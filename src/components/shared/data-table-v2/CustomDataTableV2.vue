<script setup lang="ts">
import { reportError } from '@/utils/diagnostics';
/**
 * CustomDataTableV2.vue
 *
 * Refactored successor to CustomDataTable — same API surface with bug fixes.
 * Exported as both CustomDataTable and CustomDataTableV2.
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
import FormDialog from '@/components/form/FormDialog.vue';
import AppForm from '@/components/form/AppForm.vue';
import FormSection from '@/components/form/FormSection.vue';
import TableReadError from './components/TableReadError.vue';
import MoneyInput from '@/components/shared/MoneyInput.vue';
import ShamsiDatePicker from '@/components/shared/ShamsiDatePicker.vue';
import ToggleSwitch from '@/components/shared/ToggleSwitch.vue';
import { useTableSelection } from '@/composables/useTableSelection';
import apiService from '@/services/apiService';
import getAxiosInstance, { tableClientKey, tableReadMessageKey } from '@/services/axiosInstance';
import { DateConverter } from '@/utils/date-convertor';
import { formatNumberWithCommas } from '@/utils/number-formatter';
import { useTableFilters } from './useTableFilters';
import { useRowIdentity, type RowSnapshot } from './useRowIdentity';
import {
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCopy,
  IconSquareX,
  IconFileExport,
  IconPlus,
  IconFilter,
  IconRefresh,
  IconSearch,
  IconPencil,
  IconTrash,
  IconEye,
  IconDownload,
  IconExternalLink,
  IconListNumbers,
  IconSettings,
  IconX
} from '@tabler/icons-vue';
import { useDisplay } from 'vuetify';
import { VDataTable, VDataTableServer } from 'vuetify/components/VDataTable';
import { useLatestRequest } from '@/composables/useLatestRequest';
import { type Component } from 'vue';
import { computed, nextTick, toRaw, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { routerKey } from 'vue-router';
import { useUiKit } from '../../../platform/uiKit';
import type { UiMessageKey } from '../../../platform/types';
import DataTableFilterFields from './components/DataTableFilterFields.vue';
import { computeActionColumnWidth, isRowAction } from './computeActionColumnWidth';
const initialized = ref(false);
const exportLoading = ref(false);

import type { ApiResponse, CustomAction, DataTableProps, Header, TableItem, TablePageLoaded } from '@/types/componentTypes/DataTableTypes';

import TableValueCell from './components/TableValueCell.vue';
import { useTablePaging } from './useTablePaging';
import {
  hasAutocomplete,
  resolveAutocompleteItems as readAutocompleteItems,
  resolveHeaderDefaultValue,
  resolveAutocompleteItemTitle,
  resolveAutocompleteItemValue,
  resolveAutocompleteReturnObject,
  resolveAutocompleteMultiple,
  isDateHeader,
  isMoneyHeader,
  isTextareaHeader,
  isToggleHeader,
  getFieldInputType,
  resolveHeaderKey,
  resolveHeaderTitle,
  isHeaderDisabled
} from './headerFieldUtils';
import type { EnhancedHeader } from './types';

const props = withDefaults(defineProps<DataTableProps>(), {
  height: 480,
  autoFetch: undefined,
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
  (e: 'read-start'): void;
  (e: 'read-error'): void;
  (e: 'page-loaded', meta: TablePageLoaded): void;
  (e: 'page-size-change', size: number): void;
  (e: 'form-submit', payload: unknown): void;
  (e: 'form-open'): void;
}>();

defineOptions({ name: 'CustomDataTableV2', inheritAttrs: false });

const resource = computed(() => props.apiResource?.trim() || '');
const localPaging = computed(() => props.dataMode === 'client' || (!resource.value && props.dataMode === undefined));
const autoRead = computed(() => props.autoFetch ?? !localPaging.value);
const items = ref<TableItem[]>([...props.items]);
// Only converted rows need a separate raw payload for custom actions.
const originals = new WeakMap<TableItem, TableItem>();
const loading = ref(false);
const error = ref<string | null>(null);
const dialog = ref(false);
const deleteDialog = ref(false);
const isEditing = ref(false);
const editedItem = ref<TableItem | null>(null);
const formModel = ref<Record<string, unknown>>({});
let sourceVersion = 0;
let switchingSource = false;
const { rowKeys, getUniqueValue, snapshot, validRow } = useRowIdentity(props, items);
let deleting: RowSnapshot | undefined;
let editing: RowSnapshot | undefined;
watch(dialog, (open) => {
  if (!open) editing = undefined;
});
watch(deleteDialog, (open) => {
  if (!open) deleting = undefined;
});
function invalidRow() {
  deleteDialog.value = false;
  snackbarMessage.value = ui.t('selectionChanged');
  snackbar.value = true;
}
const editor = computed(() => (isEditing.value ? props.editForm : props.createForm));
const editorComponent = computed(() => editor.value?.component ?? props.formComponent);
const legacyEditor = computed(() => !!props.formComponent && !editor.value?.component);
const filterComponent = computed(() => props.filterForm?.component ?? props.filterComponent);
const viewOpen = ref(false);
const viewItem = ref<TableItem>();
const managedForm = computed(() => !!editorComponent.value && !!props.submitHandler && !props.formOwnsSubmit);
const feedback = ref<{ formError?: string; fieldErrors?: Record<string, string[]> }>({});
const editorProps = computed(() =>
  managedForm.value
    ? {
        ...props.formProps,
        ...editor.value?.props,
        loading: mutation.value === 'save',
        fieldErrors: feedback.value.fieldErrors ?? {},
        formError: feedback.value.formError ?? ''
      }
    : { ...props.formProps, ...editor.value?.props }
);

async function submitOwned(value: unknown) {
  if (!dialog.value || (!props.formOwnsSubmit && !managedForm.value)) return;
  if (isEditing.value && !validRow(editing)) return invalidRow();
  if (props.formOwnsSubmit) return emit('form-submit', value);
  if (!props.submitHandler || mutationPending.value) return;
  const version = sourceVersion;
  mutation.value = 'save';
  feedback.value = {};
  try {
    const result = await props.submitHandler(value, isEditing.value ? { action: 'edit', key: editing?.key } : { action: 'create' });
    if (version !== sourceVersion || result === 'cancelled') return;
    if (result !== true) {
      feedback.value =
        result && typeof result === 'object' && (result.formError || Object.keys(result.fieldErrors ?? {}).length)
          ? result
          : { formError: ui.t('saveFailed') };
      return;
    }
    dialog.value = false;
    if (resource.value) await refreshAfterWrite();
  } catch (err) {
    if (version !== sourceVersion) return;
    feedback.value = { formError: ui.t('saveFailed') };
    reportError(err);
  } finally {
    if (version === sourceVersion) mutation.value = null;
  }
}

const snackbar = ref(false);
const snackbarMessage = ref('');
// vue-router is an optional peer: resolve it without the injection warning that
// useRouter() emits in router-less apps. Only route actions require it.
const router = inject(routerKey, null);
const ui = useUiKit();
const readMessage = inject(tableReadMessageKey, undefined);

function readFailure(cause: unknown) {
  const failure = cause as { response?: { data?: unknown }; request?: unknown } | null;
  if (!failure?.response) return ui.t(failure?.request ? 'networkError' : 'unexpectedError');
  try {
    return readMessage?.(failure.response.data)?.trim() || ui.t('unexpectedError');
  } catch {
    return ui.t('unexpectedError');
  }
}

type ReadParams = Record<string, unknown>;
let retryAppend = false;
let failedParams: ReadParams | undefined;

// Vue filter values can contain reactive arrays and nested records.
function copyParam(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(copyParam);
  if (value instanceof Date) return new Date(value.getTime());
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return copyParams(value as ReadParams);
  }
  return value;
}

function copyParams(params: ReadParams): ReadParams {
  return Object.fromEntries(Object.entries(params).map(([key, value]) => [key, copyParam(value)]));
}

function retryRead() {
  if (loading.value || isLoadingMore.value) return;
  return retryAppend ? loadMore() : readPage(undefined, failedParams);
}

function failRead(cause: unknown) {
  error.value = readFailure(cause);
  emit('read-error');
}
const expandedMobileCards = ref(new Set<string | number>());
const {
  validSize,
  itemsPerPage,
  totalSize,
  totalPages,
  currentPage,
  sortBy,
  serverSort,
  recordCount,
  pageCount,
  orderedRows,
  visibleRows
} = useTablePaging(props, items, localPaging, ui.locale);
// Keep the request cursor for retry, but describe the rows still on screen.
const loadedPage = ref<{ page: number; size: number } | null>(null);
const displayedPage = computed(() =>
  !localPaging.value && (loading.value || error.value) && loadedPage.value
    ? loadedPage.value
    : { page: currentPage.value, size: itemsPerPage.value }
);
const pageSizeOptions = [10, 25, 50, 100];
const filterDialog = ref(false);
const {
  filterModel,
  filterOperatorModel,
  externalCriteria,
  getFilters,
  setCriteria,
  cleanFilterModel,
  hasActiveInlineFilters,
  getHeaderFilterOperators,
  getDefaultFilterOperator,
  hasFilterOperators,
  requestFilters
} = useTableFilters(props, ui);
const isLoadingMore = ref(false);
const hasMore = ref(true);
const reads = useLatestRequest();
let componentActive = true;
// Explicit modes render exactly the rows supplied here, including appended server pages.
const explicitPaging = computed(() => localPaging.value || props.dataMode === 'server');
const renderer = computed(() => (explicitPaging.value ? VDataTableServer : VDataTable));
const selection = useTableSelection(visibleRows, {
  // Bulk actions can operate on more than one row.  Keep the caller's
  // multiSelect choice instead of forcing radio-style selection.
  multiSelect: props.multiSelect,
  uniqueKey: (row) => getUniqueValue(row),
  groupBy: props.groupBy,
  defaultExpanded: props.defaultExpanded
});

// Override toggleSelection in bulk mode to ensure single selection
const originalToggleSelection = selection.toggleSelection;
selection.toggleSelection = (item: TableItem) => {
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
const selectedKeys = selection.selectedKeys;
const pageSelectionCount = computed(() => visibleRows.value.filter((row) => selectedKeys.value.has(getUniqueValue(row))).length);
const selectAll = computed({
  get: () =>
    localPaging.value ? visibleRows.value.length > 0 && pageSelectionCount.value === visibleRows.value.length : selection.allSelected.value,
  set: (val: boolean) => {
    if (val) {
      selection.toggleSelectAll();
    } else {
      selection.clearSelection();
    }
  }
});
const groupedItems = selection.groupedItems;

// Computed flag to determine if any actions should be shown
const hasAnyActions = computed(() => {
  // If bulkMode is true, don't show actions column in table
  if (props.bulkMode) {
    return false;
  }

  const hasCrudActions = props.actions?.some(isRowAction);
  const hasRoutes = !!props.routes && (typeof props.routes === 'function' || Object.keys(props.routes).length > 0);
  const hasDownloadLinks = !!props.downloadLink && Object.keys(props.downloadLink).length > 0;
  const hasCustomActions = Array.isArray(props.customActions) && props.customActions.length > 0;
  const hasCustomButtons = (Array.isArray(props.customButtons) && props.customButtons.length > 0) || !!props.customButtonsFn;
  return hasCrudActions || hasRoutes || hasDownloadLinks || hasCustomActions || hasCustomButtons;
});

// Function to get routes for a specific item
const getRoutesForItem = (item: TableItem): Record<string, string> => {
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
const { width: viewportWidth } = useDisplay();
const mobileCardsEnabled = computed(() => props.mobileCardView && !props.groupBy && viewportWidth.value < 960);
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
  if (!Number.isSafeInteger(next) || next < 1 || next === itemsPerPage.value) return;

  itemsPerPage.value = next;
  currentPage.value = 1;
  emit('page-size-change', next);
  if (!localPaging.value) debouncedFetchData();
}

const selectionHeader = { title: '', key: 'selection', sortable: false, width: 50 } as const;

const buildTableHeaders = () => {
  const visibleHeaders = autoHeaders.value.filter((header) => isColumnVisible(header.key));
  const base = [...(props.selectable ? [selectionHeader] : []), ...visibleHeaders];
  if (!hasAnyActions.value) return base;
  return [
    ...base,
    { title: ui.t('actions'), key: 'actions', align: 'center' as const, sortable: false, width: computeActionColumnWidth(props) }
  ];
};

const groupedHeaders = computed(() => buildTableHeaders());
const normalHeaders = computed(() => buildTableHeaders());

const resolveAutocompleteItems = (header: Header, context?: Record<string, unknown>) =>
  readAutocompleteItems(header, context, formModel.value);

// Filter headers to exclude fields marked with excludeFromForm
const formHeaders = computed((): Header[] => {
  return props.headers.filter((header) => !header.excludeFromForm) as Header[];
});

const dateKeys = computed(() => props.headers.filter(isDateHeader).map((header) => header.key));
function displayRows(rows: TableItem[]): TableItem[] {
  const keys = dateKeys.value;
  if (!keys.length) return rows.slice();
  return rows.map((row) => {
    let converted: TableItem | undefined;
    for (const key of keys) {
      const raw = row[key];
      if (!raw) continue;
      try {
        const value = DateConverter.toShamsi(raw as string);
        converted ??= { ...row };
        converted[key] = value;
      } catch (error) {
        reportError('Date convert error: ' + key, error);
      }
    }
    if (converted) originals.set(converted, row);
    return converted ?? row;
  });
}
// Note: Grouping logic is handled by useTableSelection composable

// Selection methods
const toggleSelection = (item: TableItem) => {
  if (!props.selectable) return;
  selection.toggleSelection(item);
  emit('update:selectedItems', selectedItems.value);
  emit('selection-change', selectedItems.value);
};

const toggleSelectAll = () => {
  if (!props.selectable || !props.multiSelect) return;
  if (localPaging.value) {
    const keys = new Set(visibleRows.value.map(getUniqueValue));
    const rest = selectedItems.value.filter((item) => !keys.has(getUniqueValue(item)));
    selectedItems.value = selectAll.value ? rest : [...rest, ...visibleRows.value];
  } else selection.toggleSelectAll();
  emit('update:selectedItems', selectedItems.value);
  emit('selection-change', selectedItems.value);
};

// Group toggle function with additional safety
const toggleGroup = (groupKey: string | number) => {
  // Small delay to ensure any focus/initialization issues are resolved
  const version = sourceVersion;
  setTimeout(() => {
    if (version === sourceVersion) selection.toggleGroup(groupKey);
  }, 0);
};

// Expand all groups
const expandAllGroups = () => selection.expandAllGroups();

// Collapse all groups
const collapseAllGroups = () => selection.collapseAllGroups();

const isSelected = (item: TableItem) => selection.isSelected(item);

// Computed properties for selection
const selectedCount = computed(() => selectedItems.value.length);
const hasSelection = computed(() => selectedItems.value.length > 0);

// Check if selected items are still present in current filtered data
const validSelectedItems = computed(() => {
  if (!props.selectable || !props.bulkMode) return selectedItems.value;

  return selectedItems.value.filter((item) => rowKeys.value.has(getUniqueValue(item)));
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
  const version = sourceVersion;
  const sourceItems = localPaging.value
    ? orderedRows.value
    : !props.dataMode && !sourceVersion && props.items.length
      ? props.items
      : items.value;

  if (!sourceItems.length) return;

  // Lazy-load the (large) Excel library only when the user actually exports,
  // so it is not part of the initial bundle.
  const [XLSXmod, { writeWorkbook }] = await Promise.all([
    import('xlsx').catch((error: unknown) => {
      throw new XlsxUnavailableError(
        'Client-side Excel export requires the optional "xlsx" dependency. Install it with "npm install xlsx".',
        { cause: error }
      );
    }),
    import('./writeWorkbook')
  ]);
  if (version !== sourceVersion) return;
  const XLSX = XLSXmod.default ?? XLSXmod;

  writeWorkbook(XLSX, sourceItems, props.headers, props.exportFileName || ui.t('exportReport'), ui, readField);
};

const handleExport = async () => {
  const version = sourceVersion;
  try {
    exportLoading.value = true;

    let params: Record<string, unknown> = requestFilters();
    if (props.showPagination !== false) {
      params = {
        ...params,
        page: currentPage.value - 1,
        size: itemsPerPage.value
      };
    }

    // ۲. گرفتن خروجی اکسل از سرور
    if (serverSort.value && props.dataMode === 'server') params.sort = serverSort.value;
    if (!canUseEndpoint(props.exportUrl)) throw new Error('Expected an API path for table export');
    const response = await apiService(componentAxiosInstance.value, resource.value).exportExcel(params, props.exportUrl);
    if (version !== sourceVersion) return;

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
    if (version !== sourceVersion) return;
    reportError('Export Error:', err);
    showExportFailure(ui.t('exportFailed'));
  } finally {
    if (version === sourceVersion) exportLoading.value = false;
  }
};

/** Developer detail goes to diagnostics; the user always gets a localized, visible message. */
const showExportFailure = (message: string) => {
  error.value = message;
  snackbarMessage.value = message;
  snackbar.value = true;
};

const onExportClick = async () => {
  const version = sourceVersion;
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
      if (version !== sourceVersion) return;
      reportError('Client Export Error:', exportError);
      showExportFailure(exportError instanceof XlsxUnavailableError ? ui.t('exportUnavailable') : ui.t('exportFailed'));
    } finally {
      if (version === sourceVersion) exportLoading.value = false;
    }
  }
};

// Method for single item selection in bulk mode
const selectSingleItem = (item: TableItem) => {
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

/**
 * Fetches data from server using current filters, query params, and pagination.
 * Converts date fields to Shamsi for display and computes grouping/selection state.
 * @param queryParams Optional extra query params to merge with filter and pagination
 */
// Map only current reads. Keep the legacy normalizer untouched without a mapper.
function mapListResponse(response: ApiResponse<TableItem>, paged: boolean) {
  if (!props.responseMapper) return response;
  const mapped = props.responseMapper(response.data);
  const data = Array.isArray(mapped) ? { content: mapped, page: undefined } : mapped;
  if (
    !Array.isArray(data?.content) ||
    data.content.some((row) => !row || typeof row !== 'object' || Array.isArray(row)) ||
    (paged &&
      (!data.page ||
        !Number.isSafeInteger(data.page.totalElements) ||
        !Number.isSafeInteger(data.page.totalPages) ||
        data.page.totalElements < 0 ||
        data.page.totalPages < 0))
  ) {
    throw new TypeError('Expected mapped rows and, for paged reads, page totals');
  }
  return { data: { content: data.content as TableItem[], page: data.page } };
}

type FetchResult = { status: 'success' | 'cancelled' | 'stale' } | { status: 'error'; error: unknown };
async function readPage(queryParams?: ReadParams, retryParams?: ReadParams): Promise<FetchResult> {
  const service = api.value;
  if (!service) {
    loading.value = false;
    return { status: 'error', error: missingResource() };
  }
  isLoadingMore.value = false;
  if (!loading.value) emit('read-start');
  const request = reads.start();
  if (!request) return { status: 'cancelled' };
  loading.value = true;
  retryAppend = false;
  failedParams = undefined;
  error.value = null;
  let params: ReadParams | undefined;

  try {
    const shouldPaginate = props.showPagination !== false && !localPaging.value;
    const requestedPage = {
      page: shouldPaginate && typeof retryParams?.page === 'number' ? retryParams.page + 1 : currentPage.value,
      size: itemsPerPage.value
    };
    params =
      retryParams ??
      copyParams({
        ...requestFilters(),
        ...queryParams,
        ...(serverSort.value ? { sort: serverSort.value } : {}),
        ...(shouldPaginate ? { page: requestedPage.page - 1, size: requestedPage.size } : {})
      });

    // A concurrent delete can remove the last page. Correct once using the same read token.
    const fetchPage = async (input: ReadParams) => {
      const raw = (await service.fetch(input, request.signal)) as ApiResponse<TableItem>;
      return request.current() ? mapListResponse(raw, shouldPaginate) : undefined;
    };
    let response = await fetchPage(params);
    if (!request.current() || !response) return { status: componentActive ? 'stale' : 'cancelled' };
    const meta = shouldPaginate ? response.data?.page : undefined;
    if (meta && Number.isSafeInteger(meta.totalPages) && meta.totalPages >= 0 && requestedPage.page > meta.totalPages) {
      requestedPage.page = Math.max(1, meta.totalPages);
      if (meta.totalElements > 0) {
        params = { ...params, page: requestedPage.page - 1 };
        response = await fetchPage(params);
        if (!request.current() || !response) return { status: componentActive ? 'stale' : 'cancelled' };
        const corrected = response.data?.page;
        if (corrected?.totalElements === 0) requestedPage.page = 1;
        else if (!corrected || requestedPage.page > corrected.totalPages) throw new RangeError('Page changed during recovery');
      }
    }
    let serverRawData: TableItem[] = [];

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
    items.value = displayRows(serverData);
    if (shouldPaginate) currentPage.value = requestedPage.page;
    loadedPage.value = shouldPaginate ? requestedPage : null;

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

    if (shouldPaginate && response.data?.page && request.current()) {
      emit('page-loaded', { page: currentPage.value, totalPages: totalPages.value, totalElements: totalSize.value, appended: false });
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
  } catch (err: unknown) {
    const failure = err && typeof err === 'object' ? err : {};
    if (!request.current() || request.signal.aborted || ('code' in failure && failure.code === 'ERR_CANCELED'))
      return { status: 'cancelled' };
    /* =========================
     * 10. Error Handling
     ========================= */
    failedParams = params;
    failRead(err);
    reportError(err);
    return { status: 'error', error: err };
  } finally {
    if (request.current()) {
      loading.value = false;
      request.finish();
    }
  }
  return { status: 'success' };
}
const fetchWithResult = (queryParams?: ReadParams) => readPage(queryParams);
const fetchData = async (queryParams?: Record<string, unknown>) => {
  await fetchWithResult(queryParams);
};
const debouncedFetchData = () => {
  if (switchingSource) return;
  if (!loading.value) emit('read-start');
  failedParams = undefined;
  retryAppend = false;
  isLoadingMore.value = false;
  loading.value = true;
  reads.schedule(() => void fetchData(), 300);
};
async function refreshAfterWrite() {
  const version = sourceVersion;
  const result = await fetchWithResult();
  if (result.status === 'error' && version === sourceVersion) {
    error.value = ui.t('savedRefreshFailed');
  }
}

// Update watcher to use debounced function
// Skip automatic refetching when using custom filter component (it handles apply via @apply event)
watch(
  [cleanFilterModel],
  () => {
    if (!filterComponent.value && autoRead.value && initialized.value) {
      debouncedFetchData();
    }
  },
  // Schedule before an explicit search so reads.start() cancels the queued auto-read.
  { deep: true, flush: 'sync' }
);

watch(
  sortBy,
  () => {
    if (!initialized.value) return;
    currentPage.value = 1;
    if (!localPaging.value) debouncedFetchData();
  },
  { deep: true }
);

// Watch for pageSize prop changes
watch(
  () => props.pageSize,
  (newPageSize) => {
    itemsPerPage.value = validSize(newPageSize);
    // Reset to first page when page size changes
    currentPage.value = 1;
    if (!localPaging.value) debouncedFetchData();
  }
);

// Watch for items changes and clear invalid selections
watch(
  () => items.value,
  () => {
    if (props.selectable && props.bulkMode && selectedItems.value.length > 0) {
      const validSelections = validSelectedItems.value;
      if (validSelections.length !== selectedItems.value.length) {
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
  sourceVersion++;
});

// Use custom axios instance if provided, otherwise use configured/default instance
// Make it accessible to all functions in this component
const appClient = inject(tableClientKey, null);
const componentAxiosInstance = computed(() => props.axiosInstance ?? appClient ?? getAxiosInstance());
function canUseEndpoint(url: string) {
  // An injected application client is for API paths only. Explicit clients keep their own routing policy.
  return !appClient || !!props.axiosInstance || !/^(?:[a-z][a-z0-9+.-]*:|\/\/)|[\\\r\n\t]/i.test(url.trim());
}
const api = computed(() =>
  resource.value && canUseEndpoint(resource.value)
    ? apiService<TableItem, TableItem, TableItem>(componentAxiosInstance.value, resource.value)
    : null
);
function missingResource() {
  const cause = new Error('CustomDataTable requires apiResource for remote operations');
  error.value = ui.t('tableResourceRequired');
  reportError(cause);
  return cause;
}
const customActionDialog = ref(false);
const customActionComponent = shallowRef<Component | string | null>(null);
const customActionItem = ref<TableItem | null>(null);

// Text preview dialog state
const textPreviewDialog = ref(false);
const previewText = ref('');
const previewTitle = ref('');
const previewItem = ref<TableItem | null>(null);

// Add scroll event handler
const handleScroll = async (event: Event) => {
  if (localPaging.value || !props.enableInfiniteScroll) return;
  const target = event.target as HTMLElement;
  const { scrollTop, scrollHeight, clientHeight } = target;

  // Check if we're near the bottom (within 100px)
  if (scrollHeight - scrollTop - clientHeight < 100 && !retryAppend && !isLoadingMore.value && hasMore.value) {
    await loadMore();
  }
};

/**
 * Loads next page and appends to current items. Preserves selection defaults.
 */
const loadMore = async () => {
  if (!api.value || localPaging.value || !props.enableInfiniteScroll || loading.value || isLoadingMore.value || !hasMore.value) return;

  const request = reads.start();
  if (!request) return;
  const appendParams = retryAppend ? failedParams : undefined;
  failedParams = undefined;
  if (retryAppend) {
    retryAppend = false;
    error.value = null;
  }
  isLoadingMore.value = true;
  const nextPage = currentPage.value + 1;
  let params: ReadParams | undefined;
  try {
    params =
      appendParams ??
      copyParams({
        ...requestFilters(),
        page: nextPage - 1,
        size: itemsPerPage.value,
        ...(serverSort.value ? { sort: serverSort.value } : {})
      });

    const rawResponse = (await api.value.fetch(params, request.signal)) as ApiResponse<TableItem>;
    if (!request.current()) return;
    const response = mapListResponse(rawResponse, true);
    const newItems = response.data?.content ?? [];

    const formattedItems = displayRows(newItems);
    currentPage.value = nextPage;
    loadedPage.value = null;
    items.value = [...items.value, ...formattedItems];
    const pageMeta = response.data?.page;
    hasMore.value = pageMeta ? currentPage.value < pageMeta.totalPages : false;

    if (pageMeta && request.current()) {
      emit('page-loaded', { page: nextPage, totalPages: pageMeta.totalPages, totalElements: pageMeta.totalElements, appended: true });
    }

    // Auto-select new items if defaultSelected prop is provided
    if (props.defaultSelected && props.selectable) {
      const newSelectedItems = formattedItems.filter((item) => item[props.defaultSelected!] === true);
      if (newSelectedItems.length > 0) {
        selectedItems.value = [...selectedItems.value, ...newSelectedItems];
        emit('update:selectedItems', selectedItems.value);
        emit('selection-change', selectedItems.value);
      }
    }
  } catch (err) {
    if (request.current()) {
      if (request.signal.aborted || (err as { code?: string } | null)?.code === 'ERR_CANCELED') return;
      failedParams = params;
      retryAppend = true;
      failRead(err);
      reportError('Error loading more items:', err);
    }
  } finally {
    if (request.current()) {
      isLoadingMore.value = false;
      request.finish();
    }
  }
};

// Expose methods to parent component
defineExpose({
  fetchData,
  fetchWithResult,
  search,
  resetSearch,
  refresh: fetchWithResult,
  retry: retryRead,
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

// Synchronous, per-table exclusion spans the mutation and its follow-up refresh.
const mutation = ref<'save' | 'delete' | 'bulk' | null>(null);
const mutationPending = computed(() => mutation.value !== null || !!props.formSubmitting);

/**
 * Opens the create/edit dialog and normalizes date fields for editing.
 */
const openDialog = (item?: TableItem) => {
  if (mutationPending.value) return;
  editing = item ? snapshot(item, true) : undefined;
  editedItem.value = item ? { ...item } : {};
  isEditing.value = !!item;
  dialog.value = true;
  if (managedForm.value) feedback.value = {};
  if (props.formOwnsSubmit && editorComponent.value) emit('form-open');

  if (!isEditing.value) {
    const defaultContext: Record<string, unknown> = { ...editedItem.value };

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
        formModel.value[header.key] = currentValue.map((item: unknown) =>
          item && typeof item === 'object' ? (readField(item, valueKey) ?? null) : item
        );
      } else if (currentValue && typeof currentValue === 'object') {
        formModel.value[header.key] = readField(currentValue, valueKey) ?? null;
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

const openDeleteDialog = (item: TableItem) => {
  if (mutationPending.value) return;
  if (loading.value) return;
  deleting = snapshot(item);
  if (!validRow(deleting)) return invalidRow();
  deleteDialog.value = true;
};

const groupDeleteDialog = ref(false);
const pendingDelete = shallowRef<{ rows: TableItem[]; ids: readonly string[] } | null>(null);

// The bulk API accepts comma-separated keys. Never serialize an empty or ambiguous key.
function bulkIds(): string[] | null {
  if (!props.enableGroupDelete || !selectedItems.value.length) return null;
  const present = rowKeys.value;
  const ids = new Set<string>();
  for (const row of selectedItems.value) {
    const key = getUniqueValue(row);
    if (!present.has(key)) return null;
    if (typeof key === 'number' ? !Number.isFinite(key) : typeof key !== 'string' || !key.trim() || key.includes(',')) return null;
    ids.add(String(key));
  }
  return [...ids];
}

function invalidateDelete() {
  pendingDelete.value = null;
  groupDeleteDialog.value = false;
  snackbarMessage.value = ui.t('selectionChanged');
  snackbar.value = true;
}

const openGroupDeleteDialog = () => {
  if (mutationPending.value || loading.value) return;
  const ids = bulkIds();
  if (!ids) return invalidateDelete();
  pendingDelete.value = { rows: items.value, ids };
  groupDeleteDialog.value = true;
};

function matchesConfirmation() {
  const snapshot = pendingDelete.value;
  if (!snapshot || snapshot.rows !== items.value) return false;
  const ids = new Set(bulkIds());
  return snapshot.ids.length === ids.size && snapshot.ids.every((id) => ids.has(id));
}

// Track membership only while confirming. Recheck synchronously on click as well.
watch(
  () => groupDeleteDialog.value && mutation.value !== 'bulk' && !matchesConfirmation(),
  (invalid) => {
    if (invalid) invalidateDelete();
  }
);
watch(groupDeleteDialog, (open) => {
  if (!open) pendingDelete.value = null;
});

const deleteGroupItems = async () => {
  if (mutationPending.value || loading.value || !groupDeleteDialog.value) return;
  if (!pendingDelete.value || !matchesConfirmation()) return invalidateDelete();
  const selectedIds = pendingDelete.value.ids;
  const version = sourceVersion;
  const service = api.value;
  if (!service) {
    missingResource();
    return;
  }
  mutation.value = 'bulk';
  try {
    const idsParam = selectedIds.map(encodeURIComponent).join(',');
    await service.delete(`?ids=${idsParam}`);
    if (version !== sourceVersion) return;

    groupDeleteDialog.value = false;
    clearSelection();
    snackbarMessage.value = ui.t('itemsDeleted', { count: selectedIds.length });
    snackbar.value = true;
    await refreshAfterWrite();
  } catch (err) {
    if (version !== sourceVersion) return;
    reportError('Bulk delete failed:', err);
    snackbarMessage.value = ui.t('bulkDeleteFailed');
    snackbar.value = true;
  } finally {
    if (version === sourceVersion) mutation.value = null;
  }
};

/**
 * Persists the current form model, converting date fields back to Gregorian
 * (optionally with timezone) before sending to the API. Refreshes the table.
 */
const saveItem = async () => {
  if (mutationPending.value || !dialog.value || !formModel.value) return;
  const version = sourceVersion;
  const service = api.value;
  if (!service) {
    missingResource();
    return;
  }
  mutation.value = 'save';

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
            .map((item: unknown) => {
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
                const itemValue = valueKey && readField(item, valueKey);
                if (itemValue !== null && itemValue !== undefined) {
                  // Try to find the full object in autocomplete items
                  const fullItem = autocompleteItems.find((autocompleteItem) => {
                    const autocompleteValue = readField(autocompleteItem, valueKey);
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

                const allPropertiesEmpty = propertyValues.every((val) => val === null || val === undefined || val === '');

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
            .filter((item) => item !== null && item !== undefined); // Remove nulls

          // Update the array
          dataToSave[header.key] = processedArray;
        } else if (currentValue === null || currentValue === undefined || currentValue === '') {
          // For single autocomplete, set to null if empty
          dataToSave[header.key] = null;
        } else if (enhancedHeader.autocompleteReturnObject !== false && typeof currentValue === 'object') {
          // For single autocomplete with return-object, try to match with full object
          const autocompleteItems = resolveAutocompleteItems(header, dataToSave);
          const valueKey = resolveAutocompleteItemValue(header);
          const itemValue = valueKey && readField(currentValue, valueKey);

          if (itemValue !== null && itemValue !== undefined) {
            const fullItem = autocompleteItems.find((autocompleteItem) => {
              const autocompleteValue = readField(autocompleteItem, valueKey);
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
      if (!editing || !validRow(editing) || getUniqueValue(dataToSave) !== editing.key) return invalidRow();
      await service.update(dataToSave);
      if (version !== sourceVersion) return;
      snackbarMessage.value = ui.t('itemUpdated');
    } else {
      const response = await service.create(dataToSave);
      if (version !== sourceVersion) return;
      snackbarMessage.value = ui.t('itemCreated');
      if (response.data) items.value.push(response.data);
    }

    snackbar.value = true;
    dialog.value = false;
    await refreshAfterWrite();
  } catch (err) {
    if (version !== sourceVersion) return;
    reportError('Save failed:', err);
    snackbarMessage.value = ui.t('saveFailed');
    snackbar.value = true;
  } finally {
    if (version === sourceVersion) mutation.value = null;
  }
};

/**
 * Deletes item by id and refreshes the list.
 */
const deleteItem = async () => {
  if (mutationPending.value || loading.value || !deleteDialog.value) return;
  if (!deleting || !validRow(deleting)) return invalidRow();
  const id = deleting.key;
  const version = sourceVersion;
  const service = api.value;
  if (!service) {
    missingResource();
    return;
  }
  mutation.value = 'delete';
  try {
    await service.delete(encodeURIComponent(String(id)));
    if (version !== sourceVersion) return;
    deleteDialog.value = false;
    items.value = items.value.filter((item) => String(getUniqueValue(item)) !== String(id));
    await refreshAfterWrite();
  } catch (err) {
    if (version !== sourceVersion) return;
    reportError('Delete failed:', err);
    snackbarMessage.value = ui.t('deleteFailed');
    snackbar.value = true;
  } finally {
    if (version === sourceVersion) mutation.value = null;
  }
};

/**
 * Navigates to a dynamic route constructed from the provided route template
 * and the selected item fields. Shows a snackbar if params are missing.
 */
const goToRoute = async (key: string, item: TableItem) => {
  if (key === 'view' && props.viewForm) {
    viewItem.value = { ...item };
    viewOpen.value = true;
    return;
  }
  const routes = getRoutesForItem(item);
  if (!routes || !routes[key] || !item) return;

  let routePath = routes[key];
  const missingParams: string[] = [];

  routePath = routePath.replace(/\{(\w+)}/g, (_, field) => {
    if (item[field] !== undefined) {
      return String(item[field]);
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
  // Row-provided download URLs must not inherit the application API transport.
  const downloadClient = props.axiosInstance ?? getAxiosInstance();
  const version = sourceVersion;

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
    if (version !== sourceVersion) return;
    const contentType = response.headers.get('content-type');
    const contentLength = response.headers.get('content-length');

    // If content-type is XML, it's likely an error response
    if (contentType && contentType.includes('xml')) {
      const errorText = await response.text();
      if (version !== sourceVersion) return;
      reportError('Server returned XML error:', errorText);
      snackbarMessage.value = `${ui.t('serverError')}: ${ui.t('fileUnavailable')}`;
      snackbar.value = true;
      return;
    }

    const blob = await response.blob();
    // Inspect the same bytes rather than consuming the response twice.
    if (contentLength && parseInt(contentLength) < 1000) {
      const responseText = await blob.text();
      if (version !== sourceVersion) return;
      if (responseText.includes('error') || responseText.includes('Error')) {
        snackbarMessage.value = `${ui.t('serverError')}: ${ui.t('fileUnavailable')}`;
        snackbar.value = true;
        return;
      }
    }

    if (version !== sourceVersion) return;
    const filename = fileUrlString.split('/').pop() || 'download';
    triggerBlobDownload(blob, filename);

    snackbarMessage.value = ui.t('downloadStarted');
    snackbar.value = true;
  } catch (error) {
    if (version !== sourceVersion) return;
    reportError('Download error:', error);

    // Method 2: Try with axios instance (includes auth headers)
    try {
      const axiosResponse = await downloadClient.get(fileUrlString, {
        responseType: 'blob',
        headers: {
          Accept: 'application/octet-stream,application/pdf,image/*,*/*'
        }
      });

      // Check response type
      if (version !== sourceVersion) return;
      const contentType = axiosResponse.headers['content-type'];

      // Do not request the same file again for diagnostics.
      if (typeof contentType === 'string' && contentType.includes('xml')) {
        reportError('Server returned XML instead of a file');
        snackbarMessage.value = `${ui.t('serverError')}: ${ui.t('fileUnavailable')}`;
        snackbar.value = true;
        return;
      }

      const blob = new Blob([axiosResponse.data]);
      const filename = fileUrlString.split('/').pop() || 'download';
      triggerBlobDownload(blob, filename);

      snackbarMessage.value = ui.t('downloadStarted');
      snackbar.value = true;
    } catch (axiosError: unknown) {
      if (version !== sourceVersion) return;
      reportError('Axios download error:', axiosError);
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
  if (!localPaging.value) debouncedFetchData();
};

// An endpoint, transport, mapper or mode change creates a new logical table, even on A -> B -> A.
watch(
  [() => props.apiResource, () => props.axiosInstance, () => props.dataMode, () => props.responseMapper],
  ([url, client], [oldUrl, oldClient]) => {
    const version = ++sourceVersion;
    switchingSource = true;
    reads.invalidate();
    loading.value = false;
    isLoadingMore.value = false;
    exportLoading.value = false;
    mutation.value = null;
    feedback.value = {};
    retryAppend = false;
    failedParams = undefined;
    error.value = null;
    snackbar.value = false;
    viewOpen.value = false;
    viewItem.value = undefined;
    dialog.value = deleteDialog.value = groupDeleteDialog.value = filterDialog.value = false;
    customActionDialog.value = textPreviewDialog.value = false;
    customActionItem.value = previewItem.value = editedItem.value = null;
    previewText.value = previewTitle.value = '';
    customActionComponent.value = null;
    editing = deleting = undefined;
    pendingDelete.value = null;
    formModel.value = {};
    isEditing.value = false;
    filterModel.value = {};
    filterOperatorModel.value = {};
    externalCriteria.value = {};
    sortBy.value = null;
    loadedPage.value = null;
    currentPage.value = 1;
    hasMore.value = false;

    items.value = !resource.value || (url === oldUrl && client === oldClient) ? [...props.items] : [];
    totalSize.value = items.value.length;
    totalPages.value = 0;
    expandedMobileCards.value.clear();
    selection.collapseAllGroups();
    if (selectedItems.value.length) clearSelection();
    void nextTick(() => {
      if (version !== sourceVersion || !componentActive) return;
      switchingSource = false;
      if (autoRead.value) void fetchData();
    });
  }
);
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
  if (autoRead.value) {
    fetchData();
  }
});

const openCustomActionDialog = (action: CustomAction, item: TableItem) => {
  customActionComponent.value = action.component;

  const originalItem = originals.get(toRaw(item));
  // Pass original server data to custom action components
  customActionItem.value = originalItem ? { ...originalItem } : { ...item };
  customActionDialog.value = true;
};

// Preserve Array.find's first match when a host supplies duplicate keys.
const headerIndex = computed(() => {
  const index = new Map<string, Header>();
  for (const header of props.headers) if (!index.has(header.key)) index.set(header.key, header);
  return index;
});
const getColumnStyle = (column: { key?: string | null }, item: TableItem) => {
  const header = headerIndex.value.get(column.key ?? '');
  if (!header) return {};

  const baseStyle = header.style || {};
  if (header.conditionalStyle) {
    const conditionalStyle = header.conditionalStyle(item[header.key], item);
    return { ...baseStyle, ...conditionalStyle };
  }
  return baseStyle;
};

function readField(value: unknown, key: string): unknown {
  return value == null ? undefined : (value as Record<string, unknown>)[key];
}
const getNestedValue = (obj: TableItem, path: string): unknown => {
  if (!path.includes('.')) return obj[path] ?? null;
  return path.split('.').reduce<unknown>((current, key) => (current ? (readField(current, key) ?? null) : null), obj);
};

/**
 * Returns the display value for a cell, applying custom renderer/formatter
 * and enum translation when configured on the column header.
 */
const getTranslatedValue = (value: unknown, column: { key?: string | null }, item: TableItem) => {
  const header = headerIndex.value.get(column.key ?? '');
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
      return formatNumberWithCommas(typeof value === 'number' || typeof value === 'bigint' ? value : String(value ?? 0), 0);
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
    return typeof value === 'string' ? translateValue(value) : value;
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
 * Opens dialog to show full text with copy functionality
 */
const openTextPreview = (text: unknown, columnTitle: string, item: TableItem) => {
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
function clearFilters() {
  setCriteria({});
  filterModel.value = {};
  filterOperatorModel.value = {};
}
const resetFilter = () => {
  clearFilters();
  currentPage.value = 1;
  debouncedFetchData();
  filterDialog.value = false;
};

function search(criteria: ReadParams = {}) {
  setCriteria(criteria);
  currentPage.value = 1;
  filterDialog.value = false;
  return fetchWithResult();
}

function resetSearch() {
  clearFilters();
  return search();
}

// Handle filter apply from custom filter component
/**
 * Receives filter data from a custom filter component and refetches.
 */
const handleFilterApply = (filterData: Record<string, unknown>) => {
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
  <div class="action-buttons atlas-toolbar d-flex align-center mb-2" v-if="!props.inlineFilter || props.settings">
    <v-btn class="atlas-create" v-if="props.actions?.includes('create')" color="primary" variant="flat" @click="openDialog()"
      ><IconPlus :size="18" aria-hidden="true" />{{ ui.t('create') }}</v-btn
    >
    <v-btn v-if="props.actions?.includes('filter')" variant="tonal" @click="filterDialog = true"
      ><IconFilter :size="17" aria-hidden="true" />{{ ui.t('filters') }}</v-btn
    >
    <v-btn v-if="props.actions?.includes('manual')" color="primary" variant="flat" @click="fetchData()"
      ><IconSearch :size="17" aria-hidden="true" />{{ ui.t('search') }}</v-btn
    >
    <v-btn class="atlas-refresh" v-if="props.showRefreshButton" variant="tonal" @click="debouncedFetchData()" :loading="loading"
      ><IconRefresh :size="17" aria-hidden="true" />{{ ui.t('refresh') }}</v-btn
    >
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
        <v-btn v-if="props.enableGroupDelete" color="error" variant="tonal" size="small" class="atlas-action" @click="openGroupDeleteDialog"
          ><IconTrash :size="16" aria-hidden="true" /> {{ ui.t('bulkDelete') }} ({{ selectedCount }})
        </v-btn>

        <!-- Individual Actions for Selected Items (only in bulk mode) -->
        <template v-if="props.bulkMode">
          <template v-for="item in validSelectedItems" :key="getUniqueValue(item)">
            <!-- CRUD Actions -->
            <v-btn
              v-if="props.actions?.includes('edit')"
              color="primary"
              variant="tonal"
              size="small"
              class="atlas-action atlas-action--edit"
              @click="openDialog(item)"
              ><IconPencil :size="16" aria-hidden="true" />{{ ui.t('edit') }}</v-btn
            >

            <v-btn
              v-if="props.actions?.includes('delete')"
              color="error"
              variant="tonal"
              size="small"
              class="atlas-action atlas-action--delete"
              @click="openDeleteDialog(item)"
              ><IconTrash :size="16" aria-hidden="true" />{{ ui.t('delete') }}</v-btn
            >

            <v-btn
              v-if="props.actions?.includes('view')"
              variant="tonal"
              size="small"
              class="atlas-action atlas-action--view"
              @click="goToRoute('view', item)"
              ><IconEye :size="16" aria-hidden="true" />{{ ui.t('view') }}</v-btn
            >

            <!-- Route Actions -->
            <template v-for="(routePath, routeKey) in getRoutesForItem(item)" :key="routeKey">
              <v-btn color="primary" size="small" class="me-2" @click="goToRoute(routeKey, item)">
                <IconExternalLink :size="16" class="me-1" aria-hidden="true" />
                {{ String(routeKey) }}
              </v-btn>
            </template>

            <!-- Download Actions -->
            <v-btn v-for="(value, key) in props.downloadLink" size="small" class="me-2" :key="key" @click="download(key, item)">
              <IconDownload :size="16" class="me-1" aria-hidden="true" />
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
                <span v-if="button.icon" class="me-1">{{ button.icon }}</span>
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
                <span v-if="button.icon" class="me-1">{{ button.icon }}</span>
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
    <AppForm hide-actions @submit="applyFilter"
      ><FormSection hide-title id="inline-filter" :title="ui.t('filters')"
        ><v-container>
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
          </v-row> </v-container></FormSection
    ></AppForm>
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
    <TableReadError v-if="error && props.groupBy" :message="error" @retry="retryRead" />
    <template v-if="loading && !isLoadingMore">
      <div class="skeleton-container" :style="{ height: `${props.height}px` }">
        <v-skeleton-loader type="table" :loading="loading" class="mx-auto" max-width="100%" :boilerplate="false" />
      </div>
    </template>
    <template v-else-if="!props.groupBy || !error || items.length > 0">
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
                  <component
                    :is="renderer"
                    v-bind="explicitPaging ? { itemsLength: group.items.length } : {}"
                    :headers="groupedHeaders"
                    :items="group.items"
                    v-model:sort-by="tableSortBy"
                    :items-per-page="!explicitPaging && props.showPagination ? itemsPerPage : -1"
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
                        :indeterminate="pageSelectionCount > 0 && pageSelectionCount < visibleRows.length"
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
                          :data-column="column.key"
                          :class="column.key === 'actions' ? 'atlas-action-cell' : undefined"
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
                            <v-btn
                              v-if="props.actions?.includes('edit')"
                              color="primary"
                              variant="tonal"
                              size="small"
                              class="atlas-action atlas-action--edit"
                              @click="openDialog(item)"
                              ><IconPencil :size="16" aria-hidden="true" />{{ ui.t('edit') }}</v-btn
                            >
                            <v-btn
                              v-if="props.actions?.includes('delete')"
                              color="error"
                              variant="tonal"
                              size="small"
                              class="atlas-action atlas-action--delete"
                              @click="openDeleteDialog(item)"
                              ><IconTrash :size="16" aria-hidden="true" />{{ ui.t('delete') }}</v-btn
                            >
                            <v-btn
                              v-if="props.actions?.includes('view')"
                              variant="tonal"
                              size="small"
                              class="atlas-action atlas-action--view"
                              @click="goToRoute('view', item)"
                              ><IconEye :size="16" aria-hidden="true" />{{ ui.t('view') }}</v-btn
                            >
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
                            <TableValueCell
                              :value="getTranslatedValue(getNestedValue(item, column.key || ''), column, item)"
                              :title="String(column.title || column.key || '')"
                              :width="column.width"
                              :header="headerIndex.get(column.key || '')"
                              :truncate="props.enableTextTruncation"
                              :limit="props.maxTextLength"
                              @preview="openTextPreview($event, String(column.title || column.key || ''), item)"
                            />
                          </template>
                        </td>
                      </tr>
                    </template>
                  </component>
                </div>
              </transition>
            </div>
          </div>
        </div>
      </div>
      <!-- Mobile card structure. The desktop table remains the default from md and up. -->
      <div v-if="mobileCardsEnabled" class="mobile-card-list" role="list">
        <TableReadError v-if="error" :message="error" @retry="retryRead" />
        <v-card
          v-for="item in visibleRows"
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
              <v-btn
                v-if="props.actions?.includes('edit')"
                color="primary"
                variant="tonal"
                size="small"
                class="atlas-action atlas-action--edit"
                @click="openDialog(item)"
                ><IconPencil :size="16" aria-hidden="true" />{{ ui.t('edit') }}</v-btn
              >
              <v-btn
                v-if="props.actions?.includes('delete')"
                color="error"
                variant="tonal"
                size="small"
                class="atlas-action atlas-action--delete"
                @click="openDeleteDialog(item)"
                ><IconTrash :size="16" aria-hidden="true" />{{ ui.t('delete') }}</v-btn
              >
              <v-btn
                v-if="props.actions?.includes('view')"
                variant="tonal"
                size="small"
                class="atlas-action atlas-action--view"
                @click="goToRoute('view', item)"
                ><IconEye :size="16" aria-hidden="true" />{{ ui.t('view') }}</v-btn
              >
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

        <div v-if="!error && items.length === 0" class="mobile-data-card__empty">{{ ui.t('noRecords') }}</div>
      </div>

      <!-- Regular Table Structure (when not grouped) -->
      <component
        :is="renderer"
        v-bind="explicitPaging ? { itemsLength: recordCount } : {}"
        v-if="!props.groupBy && !mobileCardsEnabled"
        :headers="normalHeaders"
        :hide-no-data="!!error"
        :items="visibleRows"
        v-model:sort-by="tableSortBy"
        :items-per-page="!explicitPaging && props.showPagination ? itemsPerPage : -1"
        hide-default-footer
        :class="['elevation-1', 'desktop-data-table', { 'bulk-select-table': props.multiSelect }]"
        :no-data-text="ui.t('noRecords')"
        hover
        :height="props.height"
        density="compact"
      >
        <template v-slot:[`body.prepend`]="{ columns }">
          <tr v-if="error" class="atlas-read-error">
            <td :colspan="Math.max(1, columns.length)"><TableReadError :message="error" @retry="retryRead" /></td>
          </tr>
        </template>
        <!-- Custom Header for Selection -->
        <template v-slot:[`header.selection`]>
          <v-checkbox
            v-if="props.selectable && props.multiSelect"
            :model-value="selectAll"
            @update:model-value="toggleSelectAll"
            :indeterminate="pageSelectionCount > 0 && pageSelectionCount < visibleRows.length"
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
              :data-column="column.key"
              :class="column.key === 'actions' ? 'atlas-action-cell' : undefined"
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
                <v-btn
                  v-if="props.actions?.includes('edit')"
                  color="primary"
                  variant="tonal"
                  size="small"
                  class="atlas-action atlas-action--edit"
                  @click="openDialog(item)"
                  ><IconPencil :size="16" aria-hidden="true" />{{ ui.t('edit') }}</v-btn
                >
                <v-btn
                  v-if="props.actions?.includes('delete')"
                  color="error"
                  variant="tonal"
                  size="small"
                  class="atlas-action atlas-action--delete"
                  @click="openDeleteDialog(item)"
                  ><IconTrash :size="16" aria-hidden="true" />{{ ui.t('delete') }}</v-btn
                >
                <v-btn
                  v-if="props.actions?.includes('view')"
                  variant="tonal"
                  size="small"
                  class="atlas-action atlas-action--view"
                  @click="goToRoute('view', item)"
                  ><IconEye :size="16" aria-hidden="true" />{{ ui.t('view') }}</v-btn
                >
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
                <TableValueCell
                  :value="getTranslatedValue(getNestedValue(item, column.key || ''), column, item)"
                  :title="String(column.title || column.key || '')"
                  :width="column.width"
                  :header="headerIndex.get(column.key || '')"
                  :truncate="props.enableTextTruncation"
                  :limit="props.maxTextLength"
                  @preview="openTextPreview($event, String(column.title || column.key || ''), item)"
                />
              </template>
            </td>
          </tr>
        </template>
      </component>

      <!-- Loading indicator for infinite scroll -->
      <div v-if="isLoadingMore" class="d-flex justify-center align-center pa-4">
        <v-progress-circular indeterminate color="primary"></v-progress-circular>
      </div>
    </template>

    <!-- Custom Pagination always visible at the bottom -->
    <div v-if="props.showPagination && (!error || items.length)" class="pagination-wrapper">
      <div class="d-flex justify-space-between align-center pa-3">
        <div class="atlas-count">
          <IconListNumbers :size="18" aria-hidden="true" /><span>
            {{ recordCount === 0 ? 0 : (displayedPage.page - 1) * displayedPage.size + 1 }}–{{
              Math.min(displayedPage.page * displayedPage.size, recordCount)
            }}
            / {{ recordCount }} {{ ui.t('records') }}</span
          >
        </div>
        <v-pagination
          class="atlas-pages"
          :model-value="displayedPage.page"
          :length="pageCount"
          :total-visible="5"
          size="small"
          @update:model-value="handlePageChange"
        />
      </div>
    </div>
  </div>

  <FormDialog
    v-model="dialog"
    :key="isEditing ? 'edit' : 'create'"
    :size="editor?.size"
    :fallback-width="editor ? 720 : 1400"
    :title="editor?.title ?? (isEditing ? ui.t('editTitle') : ui.t('createTitle'))"
    :aria-label="editor?.title ?? ui.t('rowEditorDialog')"
    :busy="mutationPending"
    :legacy="legacyEditor"
    :submit-label="isEditing ? ui.t('save') : ui.t('create')"
  >
    <component
      v-if="editorComponent"
      :is="editorComponent"
      v-bind="editorProps"
      v-model="formModel"
      @submit="legacyEditor || managedForm || props.formOwnsSubmit ? submitOwned($event) : saveItem()"
    />
    <AppForm v-else @submit="saveItem">
      <FormSection id="table-editor" :title="editor?.title ?? (isEditing ? ui.t('editTitle') : ui.t('createTitle'))">
        <v-row>
          <v-col
            v-for="header in formHeaders"
            :key="resolveHeaderKey(header)"
            :cols="12"
            :md="header.cols ? (typeof header.cols === 'number' ? header.cols : Number(header.cols)) : 4"
          >
            <template v-if="!header.hidden">
              <ShamsiDatePicker
                v-if="isDateHeader(header)"
                v-model="formModel[resolveHeaderKey(header)] as string | [string, string] | null"
                :label="resolveHeaderTitle(header)"
                :disabled="isHeaderDisabled(header)"
                :mode="header.dateMode || 'single'"
              />
              <v-autocomplete
                v-else-if="hasAutocomplete(header)"
                v-model="formModel[resolveHeaderKey(header)]"
                :label="resolveHeaderTitle(header)"
                :items="resolveAutocompleteItems(header, formModel)"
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
                v-model="formModel[resolveHeaderKey(header)] as string | boolean"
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
    </AppForm>
    <template v-if="legacyEditor" #actions="{ cancel }">
      <v-btn variant="tonal" color="error" :disabled="mutationPending" @click="cancel">{{ ui.t('cancel') }}</v-btn>
      <v-btn
        v-if="!managedForm && !props.formOwnsSubmit"
        color="primary"
        :loading="mutation === 'save'"
        :disabled="mutationPending"
        @click="saveItem"
        >{{ isEditing ? ui.t('save') : ui.t('create') }}</v-btn
      >
    </template>
  </FormDialog>
  <FormDialog v-if="props.viewForm" v-model="viewOpen" :title="props.viewForm.title ?? ui.t('view')" :size="props.viewForm.size" read-only>
    <component :is="props.viewForm.component" v-bind="props.viewForm.props" :model-value="viewItem" />
  </FormDialog>

  <v-dialog v-model="deleteDialog" :persistent="mutationPending" max-width="400" :aria-label="ui.t('deleteRowDialog')">
    <v-card>
      <v-card-title>{{ ui.t('deleteItemTitle') }}</v-card-title>
      <v-card-text>{{ ui.t('deleteItemDescription') }}</v-card-text>
      <v-card-actions>
        <v-btn color="grey" :disabled="mutationPending" @click="deleteDialog = false">{{ ui.t('cancel') }}</v-btn>
        <v-btn color="red" :loading="mutation === 'delete'" :disabled="mutationPending || loading" @click="deleteItem()">{{
          ui.t('delete')
        }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Group Delete Confirmation Dialog -->
  <v-dialog v-model="groupDeleteDialog" :persistent="mutationPending" max-width="500" :aria-label="ui.t('bulkDeleteDialog')">
    <v-card>
      <v-card-title class="text-h6">
        <v-icon color="red" class="me-2">🗑️</v-icon>
        {{ ui.t('bulkDelete') }}
      </v-card-title>
      <v-card-text>
        <p>
          {{ ui.t('deleteSelectedDescription', { count: pendingDelete?.ids.length ?? 0 }) }}
        </p>
        <v-alert type="warning" variant="tonal" class="mt-3">{{ ui.t('irreversibleAction') }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn color="grey" :disabled="mutationPending" @click="groupDeleteDialog = false">{{ ui.t('cancel') }}</v-btn>
        <v-btn color="red" @click="deleteGroupItems" :disabled="mutationPending || loading" :loading="mutation === 'bulk'"
          >{{ ui.t('delete') }} {{ pendingDelete?.ids.length ?? 0 }} {{ ui.t('items') }}</v-btn
        >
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
  <FormDialog
    v-model="filterDialog"
    :title="props.filterForm?.title ?? ui.t('filters')"
    :size="props.filterForm?.size"
    :fallback-width="props.filterForm ? 720 : 1600"
    content-class="white-list-filter-dialog"
    :legacy="!!props.filterComponent && !props.filterForm?.component"
    :reset="resetFilter"
    :submit-label="ui.t('applyFilters')"
  >
    <component
      v-if="filterComponent"
      :is="filterComponent"
      v-bind="props.filterForm?.props"
      v-model="filterModel"
      @apply="handleFilterApply"
    />
    <AppForm v-else @submit="applyFilter">
      <FormSection id="table-filter" :title="props.filterForm?.title ?? ui.t('filters')">
        <v-row>
          <v-col
            v-for="header in formHeaders"
            :key="resolveHeaderKey(header)"
            :cols="12"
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
                v-model="filterModel[resolveHeaderKey(header)] as string | [string, string] | null"
                :label="resolveHeaderTitle(header)"
                :disabled="isHeaderDisabled(header)"
                :mode="header.dateMode || 'single'"
              />
              <v-autocomplete
                v-else-if="hasAutocomplete(header)"
                v-model="filterModel[resolveHeaderKey(header)]"
                :label="resolveHeaderTitle(header)"
                :items="resolveAutocompleteItems(header, filterModel)"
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
                v-model="filterModel[resolveHeaderKey(header)] as string | boolean"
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
      </FormSection>
    </AppForm>
  </FormDialog>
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
