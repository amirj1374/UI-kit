# Data Table Composables

Composables for managing data table functionality.

## useDataTable

This standalone helper uses one-based page, per_page and meta through getAxiosInstance(). CustomDataTable already handles its own zero-based page, size and page metadata. Do not mount both loaders for one table.

~~~ts
import { useDataTable } from '@amirjalili1374/ui-kit'

const { items, loading, pagination, fetchData, loadMore, setPage } =
  useDataTable({ apiResource: '/api/users', autoFetch: false })

await fetchData()
~~~

Call fetchData again to reload. Automatic initial fetching is enabled unless autoFetch is false.

## useTableActions, useTableHeaders and useTableSelection

For a standalone table, share one row interface between callbacks. Pass the headers array and the items ref directly. The second argument holds options.

~~~ts
import { ref } from 'vue'
import { useTableActions, useTableHeaders, useTableSelection, type TableHeader } from '@amirjalili1374/ui-kit'

interface Row { id: number; title: string }
const rows = ref<Row[]>([{ id: 0, title: 'Zero' }])
const columns: TableHeader<Row>[] = [{ key: 'title', formatter: row => row.title }]
const { headers, visibleColumns, getColumnByKey } = useTableHeaders(columns)
const { openDialog, formModel, resetDialogs } = useTableActions<Row>()
const selection = useTableSelection(rows, { uniqueKey: row => row.id })
~~~

- openDialog() starts a new record. openDialog(row) shallow-copies the row into a partial form. Nested objects can still be shared. resetDialogs() clears edit and delete targets.
- headers is computed. A formatter receives (row, column, cellValue, index). Narrow cellValue before using it. The component's Header formatter has a different signature.
- toggleSelection(row), toggleSelectAll() and clearSelection() update selectedItems and selectedKeys. Use isSelected(row) to check one row.

For CustomDataTable, pass component props directly. These helpers are optional and should not duplicate state already owned by the component.
