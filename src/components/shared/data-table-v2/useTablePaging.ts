import { ref, computed, watch, type Ref } from 'vue';
import type { DataTableProps, TableItem } from '@/types/componentTypes/DataTableTypes';
export function useTablePaging(
  props: DataTableProps & { pageSize: number; showPagination: boolean },
  items: Ref<TableItem[]>,
  localPaging: Ref<boolean>,
  locale: Ref<string>
) {
  const validSize = (size: number) => (Number.isSafeInteger(size) && size > 0 ? size : 10);
  const itemsPerPage = ref(validSize(props.pageSize));
  // Client mode counts the provided rows; a server fetch replaces it with page.totalElements.
  const totalSize = ref(props.items?.length ?? 0);
  const totalPages = ref(0);
  const currentPage = ref(1);
  const sortBy = ref<{ key: string; order: 'asc' | 'desc' } | null>(null);

  const serverSort = computed(() => {
    const sort = sortBy.value;
    if (!sort || localPaging.value) return;
    const key = props.dataMode === 'server' ? props.headers.find((h) => h.key === sort.key)?.sortKey || sort.key : sort.key;
    return key + ',' + sort.order;
  });
  const localPages = computed(() => (props.showPagination ? Math.ceil(items.value.length / Math.max(1, itemsPerPage.value)) : 1));
  const recordCount = computed(() => (localPaging.value ? items.value.length : totalSize.value));
  const pageCount = computed(() => (localPaging.value ? localPages.value : totalPages.value));
  watch(localPages, (count) => {
    if (localPaging.value) currentPage.value = Math.min(currentPage.value, Math.max(1, count));
  });
  const collator = computed(() => new Intl.Collator(locale.value, { numeric: true, sensitivity: 'base' }));
  const orderedRows = computed(() => {
    const sort = sortBy.value;
    if (!localPaging.value || !sort) return items.value;
    const path = sort.key.split('.');
    const keyOf = (row: TableItem) =>
      Object.hasOwn(row, sort.key)
        ? row[sort.key]
        : path.reduce<unknown>(
            (value, key) => (value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined),
            row
          );
    const compare = collator.value.compare;
    const direction = sort.order === 'desc' ? -1 : 1;
    return items.value
      .map((row) => ({ row, value: keyOf(row) }))
      .sort((a, b) => {
        const x = a.value,
          y = b.value;
        if (x == null || y == null) return Number(x == null) - Number(y == null);
        return direction * (typeof x === 'number' && typeof y === 'number' ? x - y : compare(String(x), String(y)));
      })
      .map((entry) => entry.row);
  });
  const visibleRows = computed(() => {
    if (!localPaging.value || !props.showPagination) return orderedRows.value;
    const start = (currentPage.value - 1) * itemsPerPage.value;
    return orderedRows.value.slice(start, start + itemsPerPage.value);
  });

  return {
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
  };
}
