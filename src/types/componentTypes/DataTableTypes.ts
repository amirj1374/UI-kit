/**
 * Enhanced type definitions for CustomDataTable component
 * Replaces all 'any' types with proper TypeScript types
 */
import type { Component, Ref } from 'vue';
import type { AxiosInstance } from 'axios';

export interface TableItem {
  id?: string | number | null;
  [key: string]: unknown;
}

export interface Header {
  title: string;
  key: string;
  align?: 'start' | 'center' | 'end';
  sortable?: boolean;
  /** Optional API field used by explicit server mode. */
  sortKey?: string;
  editable?: boolean;
  filterable?: boolean;
  width?: number;
  hidden?: boolean;
  defaultValue?: unknown;
  style?: Record<string, string>;
  translate?: boolean;
  options?: Array<{ title: string; value: string | number | boolean }>;
  conditionalStyle?: (value: unknown, item: TableItem) => Record<string, string>;
  nestedKey?: string;
  customRenderer?: (item: TableItem) => string | number | boolean;
  formatter?: (value: unknown, item: TableItem) => string;
  type?: 'text' | 'date' | 'textarea' | 'money' | 'toggle' | 'toggleSwitch' | 'autocomplete' | string; // Field type for form rendering
  autocompleteItems?: unknown[] | Ref<unknown[] | undefined> | ((context?: Record<string, unknown>) => unknown[] | undefined);
  autocompleteItemTitle?: string;
  autocompleteItemValue?: string;
  autocompleteReturnObject?: boolean;
  autocompleteMultiple?: boolean;
  truncate?: boolean; // Enable truncation for this column (requires enableTextTruncation prop)
  showCopyButton?: boolean; // Show copy button for this column (works even without truncation)
  cols?: number | string; // Column span for form layout (default: 12 for mobile, 4 for md and up)
  dir?: 'ltr' | 'rtl'; // Text direction for the input field
  excludeFromForm?: boolean; // If true, field will be shown in table but excluded from create/edit forms (e.g., createdAt, updatedAt)
  /** Pin this column to the mobile card summary. Lower values appear first. */
  mobilePriority?: number;
  /** Exclude this column from the mobile card entirely. */
  mobileHidden?: boolean;
  // Deprecated: Use type='date' instead
  isDate?: boolean;
  // Deprecated: Use type='textarea' instead
  textarea?: boolean;
  // Deprecated: Use type='toggle' or type='toggleSwitch' instead
  toggleSwitch?: boolean;

  /**
   * Optional list of supported filter operators for this column when using
   * the auto-generated filter form.
   * Example (Java/Spring style): ['equals', 'in', 'contains']
   */
  filterOperators?: FilterOperator[];

  /**
   * Default filter operator for this header in the auto filter UI.
   * Defaults to 'equals' when not provided.
   */
  defaultFilterOperator?: FilterOperator;

  /**
   * Date picker mode for date type headers.
   * - 'single': Single date selection (default)
   * - 'range': Date range selection (returns [startDate, endDate])
   */
  dateMode?: 'single' | 'range';
}

export interface CustomAction {
  title: string;
  component: Component | string;
  condition?: (item: TableItem) => boolean;
}

export interface CustomButtonAction {
  icon?: string;
  label: string;
  color?: string;
  onClick: (item: TableItem) => void;
  disabled?: boolean;
}

export interface PaginationConfig {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface TableRoutes {
  [key: string]: string;
}

export interface TableQueryParams {
  [key: string]: unknown;
}

export interface DownloadLink {
  [key: string]: string;
}

/**
 * Supported Java-style filter operators for auto-generated filters.
 * These typically map to backend query params like `field.equals`, `field.in`, etc.
 */
export type FilterOperator =
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'doesNotContain'
  | 'in'
  | 'specified'
  | 'greaterThan'
  | 'lessThan'
  | 'greaterThanOrEqual'
  | 'lessThanOrEqual';

export type ServerFieldErrors = Record<string, string[]>;
export interface TablePageLoaded {
  /** One-based UI page. */
  page: number;
  totalPages: number;
  totalElements: number;
  appended: boolean;
}

export type TableSubmitResult =
  | boolean
  | 'cancelled'
  | {
      formError?: string;
      fieldErrors?: ServerFieldErrors;
    };

export type TableSubmitHandler = (
  ...args: [payload: unknown, context: { action: 'create' | 'edit'; key?: string | number }]
) => Promise<TableSubmitResult>;
export type TablePageTotals = Pick<ApiResponse['data']['page'], 'totalElements' | 'totalPages'>;
export type TableMappedPage = TablePageTotals & { number?: number; size?: number };
export type TableResponseMapper = (...args: [body: unknown]) => object[] | { content: object[]; page?: TableMappedPage };

export type TableDialogSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';
export interface TableFormConfig {
  component?: Component | string;
  title?: string;
  size?: TableDialogSize;
  props?: Record<string, unknown>;
}

export interface DataTableProps {
  createForm?: TableFormConfig;
  editForm?: TableFormConfig;
  filterForm?: TableFormConfig;
  viewForm?: TableFormConfig & { component: Component | string };
  /** Map the HTTP body before normalizing list reads, including infinite scroll. */
  responseMapper?: TableResponseMapper;
  /** A custom form emits submit. Only true commits. formOwnsSubmit takes precedence. */
  submitHandler?: TableSubmitHandler;
  /** Required for server data, automatic loads and built-in remote CRUD. */
  apiResource?: string;
  /** Omit to keep the legacy Vuetify / HTTP behavior. */
  dataMode?: 'client' | 'server';
  headers: Header[];
  /** Client-side rows. Optional: defaults to [] and server mode loads rows via `apiResource`. */
  items?: TableItem[];
  actions?: ('create' | 'edit' | 'delete' | 'view' | 'filter' | 'manual')[];
  routes?: TableRoutes | ((item: TableItem) => TableRoutes);
  downloadLink?: DownloadLink;
  formComponent?: Component | string; // Vue component
  /** Additional props passed to the custom form. */
  formProps?: Record<string, unknown>;
  /** Let the custom form submit and forward its payload through form-submit. */
  formOwnsSubmit?: boolean;
  /** Keep the editor open while the application saves its custom form. */
  formSubmitting?: boolean;
  customActions?: CustomAction[];
  customButtons?: CustomButtonAction[];
  customButtonsFn?: (item: TableItem) => CustomButtonAction[];
  filterComponent?: Component | string; // Vue component
  autoFetch?: boolean;
  queryParams?: TableQueryParams;
  showPagination?: boolean;
  /** Defaults to 480px. */
  height?: number;
  /** @deprecated V2 reads showPagination and pageSize instead. */
  pagination?: PaginationConfig | boolean;
  showRefreshButton?: boolean;
  globalFetch?: boolean;
  title?: string;
  selectable?: boolean;
  multiSelect?: boolean;
  selectedItems?: TableItem[];
  uniqueKey?: string | ((item: TableItem) => string | number);
  pageSize?: number;
  groupBy?: string | ((item: TableItem) => string | number);
  groupHeaderTemplate?: (groupKey: string | number, groupItems: TableItem[]) => string;
  defaultExpanded?: boolean;
  defaultSelected?: string;
  dateWithTimezone?: boolean;
  bulkMode?: boolean;
  axiosInstance?: AxiosInstance; // Optional custom axios instance
  enableTextTruncation?: boolean; // Enable text truncation feature globally (default: false)
  maxTextLength?: number; // Maximum characters to show before truncating (default: 50, only used when enableTextTruncation is true)
  filterAdapter?: (rawFilter: FilterModel) => Record<string, unknown>;
  inlineFilter?: boolean;
  filters?: Record<string, unknown>;
  enableGroupDelete?: boolean;
  enableInfiniteScroll?: boolean;
  settings?: boolean;
  visibleColumns?: string[];
  enableExport?: boolean;
  exportUrl?: string;
  exportFileName?: string;
  /** Render rows as cards on small screens. Desktop/tablet table rendering is unchanged. */
  mobileCardView?: boolean;
  /** Explicit header keys shown in the always-visible part of a mobile card. */
  mobileCardFields?: string[];
  /** Header key used as the mobile card title. Defaults to the first summary field. */
  mobileTitleKey?: string;
  /** Number of summary fields when mobileCardFields is omitted. */
  mobileCardFieldCount?: number;
}

export interface ApiResponse<T = TableItem> {
  data: {
    content: T[];
    page: {
      totalElements: number;
      totalPages: number;
      number: number;
      size: number;
    };
  };
}

export interface FilterModel {
  [key: string]: unknown;
}

export interface SortConfig {
  key: string;
  order: 'asc' | 'desc';
}

export interface GroupedItems {
  [key: string]: TableItem[];
}

export interface SelectionState {
  selectedItems: TableItem[];
  isAllSelected: boolean;
  isIndeterminate: boolean;
}
