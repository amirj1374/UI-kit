import { computed, type Ref } from 'vue';
import type { DataTableProps, TableItem } from '@/types/componentTypes/DataTableTypes';
export type RowSnapshot = { key: string | number; rows: TableItem[]; row: TableItem };

export function useRowIdentity(props: Pick<DataTableProps, 'uniqueKey'>, items: Ref<TableItem[]>) {
  const keyPath = computed(() => (typeof props.uniqueKey === 'string' ? props.uniqueKey.split('.') : []));
  function getUniqueValue(item: TableItem): string | number {
    if (typeof props.uniqueKey === 'function') return props.uniqueKey(item);
    return keyPath.value.reduce<unknown>((value, key) => (value == null ? undefined : (value as Record<string, unknown>)[key]), item) as
      string | number;
  }

  // Typed membership is distinct from the serialized path used by a single write.
  const rowKeys = computed(() => new Set(items.value.map(getUniqueValue)));
  const pathCounts = computed(() => {
    const counts = new Map<string, number>();
    for (const row of items.value) {
      const key = String(getUniqueValue(row));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  });

  function snapshot(row: TableItem, edit = false): RowSnapshot | undefined {
    const key = getUniqueValue(row);
    if (edit && key === '' && typeof props.uniqueKey === 'string' && props.uniqueKey !== 'id') return { key, rows: items.value, row };
    if (typeof key === 'number' ? !Number.isFinite(key) : typeof key !== 'string' || !key.trim() || key === '.' || key === '..') return;
    return { key, rows: items.value, row };
  }
  function validRow(s?: RowSnapshot) {
    return (
      !!s &&
      s.rows === items.value &&
      getUniqueValue(s.row) === s.key &&
      rowKeys.value.has(s.key) &&
      pathCounts.value.get(String(s.key)) === 1
    );
  }

  return { rowKeys, getUniqueValue, snapshot, validRow };
}
