# Data Table Types

TypeScript interfaces and types for CustomDataTable component.

## Header

Component column definition. Its formatter receives (value, item) and returns text. Narrow unknown values before use. The separate TableHeader<Row> belongs to useTableHeaders and takes the row first. See [standalone helpers](../composables/DATA_TABLE.md).

```typescript
interface Header {
  title: string
  key: string
  sortable?: boolean
  width?: number
  align?: 'start' | 'center' | 'end'
  truncate?: boolean
  showCopyButton?: boolean
  cols?: number | string
  type?: string
  dir?: 'ltr' | 'rtl'
  // ... other properties
}
```

## TableItem

Data item interface for table rows.

```typescript
interface TableItem {
  id?: string | number | null
  [key: string]: unknown
}
```

## DataTableProps

DataTableProps is the public component contract. DataTableV2Props is its alias. The old singular DataTableType describes legacy state. See [usage and defaults](../components/DATA_TABLE_V2.md#minimal-tables).

```typescript
interface DataTableProps {
  headers: Header[]
  items?: TableItem[]
  dataMode?: 'client' | 'server'
  apiResource?: string
  height?: number
  autoFetch?: boolean
  pageSize?: number
  showPagination?: boolean
  responseMapper?: TableResponseMapper
  submitHandler?: TableSubmitHandler
  axiosInstance?: AxiosInstance
  maxTextLength?: number
  // ... other props
}
```

## CustomAction

Custom action button interface.

```typescript
interface CustomAction {
  title: string
  component: Component
  condition?: (item: TableItem) => boolean
}
```

## CustomButtonAction

Custom button action interface.

```typescript
interface CustomButtonAction {
  label: string
  color?: string
  variant?: string
  onClick: (item: TableItem) => void
  condition?: (item: TableItem) => boolean
}
```

