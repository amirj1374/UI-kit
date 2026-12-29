import { ref, computed } from 'vue';
import type { DataTableProps, Header, FilterOperator } from '@/types/componentTypes/DataTableTypes';
import type { UiMessageKey } from '@/platform/types';
import type { UiKitContext } from '@/platform/uiKit';
import { defaultFilterAdapter } from '@/utils/defaultFilterAdapter';
export function useTableFilters(props: DataTableProps, ui: UiKitContext) {
  const externalCriteria = ref({});

  const getFilters = (): Record<string, unknown> => ({ ...cleanFilterModel.value });

  const setCriteria = (criteria: Record<string, unknown>) => {
    externalCriteria.value = { ...(criteria || {}) };
  };

  const filterModel = ref<Record<string, unknown>>({});
  const filterOperatorModel = ref<Record<string, FilterOperator>>({});

  const hasActiveInlineFilters = computed(() => {
    return Object.values(filterModel.value).some((val) => val !== null && val !== undefined && val !== '');
  });

  function resolveFilter(raw: Record<string, unknown>) {
    if (props.filterAdapter) {
      return props.filterAdapter(raw);
    }

    return defaultFilterAdapter(raw);
  }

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
    const configured = header.filterOperators as FilterOperator[] | undefined;
    const effective: FilterOperator[] =
      configured && configured.length > 0 ? configured : (['equals', 'contains', 'in'] as FilterOperator[]);
    return effective.map((op) => ({
      value: op,
      label: FILTER_OPERATOR_LABEL_KEYS[op] ? ui.t(FILTER_OPERATOR_LABEL_KEYS[op]) : op
    }));
  };

  const getDefaultFilterOperator = (header: Header): FilterOperator => {
    const configured = header.defaultFilterOperator as FilterOperator | undefined;
    return configured || 'equals';
  };

  // Check if a header has filter operators configured (Java-style filtering)
  const hasFilterOperators = (header: Header): boolean => {
    const operators = header.filterOperators as FilterOperator[] | undefined;
    return Array.isArray(operators) && operators.length > 0;
  };

  // Build backend-ready filter params
  // - If header has filterOperators configured: Java-style (field.equals, field.in, ...)
  // - Otherwise: Normal format (field=value)
  const buildFilterParams = (): Record<string, unknown> => {
    // For custom filterComponent we keep legacy behavior and send model as-is
    if (props.filterForm?.component || props.filterComponent) {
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

  function requestFilters() {
    const adapted = resolveFilter(buildFilterParams());
    const criteria = externalCriteria.value;
    return { ...(Object.keys(criteria).length ? {} : adapted), ...props.queryParams, ...criteria };
  }
  return {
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
  };
}
