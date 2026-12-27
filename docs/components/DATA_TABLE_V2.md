# CustomDataTableV2

This is the current data-table implementation. `CustomDataTable` and
`CustomDataTableV2` both export this component; the old name is retained as a
backward-compatible import alias. There is no separate V1 implementation on `v2`.

## Migration

```vue
<script setup lang="ts">
import { CustomDataTableV2, type Header } from '@amirjalili1374/ui-kit'
</script>

<template>
  <CustomDataTableV2
    api-resource="/api/users"
    :headers="headers"
    :height="500"
    v-model:selected-items="selected"
  />
</template>
```

## Compatibility behavior

- Local `items` initialize the rendered rows and stay synchronized on prop updates.
- `v-model:selectedItems` syncs from parent (watch + initial mount)
- Delete uses `uniqueKey`, not hardcoded `id`
- Infinite scroll: opt-in via `enableInfiniteScroll` (wired to `@scroll` on container)
- `loadMore` uses correct `response.data.page.totalPages` and full filter/criteria merge
- Removed dead code (`filters` reactive orphan, `globalSearchMode`, duplicate filter-dialog watch)
- Fixed save button typo (`var` attribute)
- Axios `content-type` check uses `typeof === 'string'`

## New prop

| Prop | Default | Description |
|------|---------|-------------|
| `enableInfiniteScroll` | `false` | Append next page when scrolling near bottom |

## Module layout

```
src/components/shared/data-table-v2/
  CustomDataTableV2.vue      # UI (migrating to smaller pieces over time)
  components/                # DataTableFilterFields
  headerFieldUtils.ts
  computeActionColumnWidth.ts
```

The component currently uses Vue Router directly. Consumers that render it must
install `vue-router` on the application. Client-side Excel export dynamically loads
the optional `xlsx` package and reports a clear error if the feature is invoked
without it.

The current remote request contract does not send sorting state. The only named
slot implemented by the component is `inline-filter-actions`. Request failures are
rendered as an accessible alert; requests are not cancelled or sequence-guarded.

See **[DATA_TABLE_V2_BEHAVIOR_CONTRACT.md](./DATA_TABLE_V2_BEHAVIOR_CONTRACT.md)**
for the tested contract and explicit remaining limitations.

Further decomposition is intentionally deferred until integration coverage exists.
Compatibility work must preserve both public export names.

Request failures show an accessible error card with a retry action. If no rows are available, the empty table is hidden; previously loaded rows remain visible after a failed refresh.

When `showPagination` is false, all returned rows are rendered without client-side pagination.

The generated create/edit editor uses `AppForm` and `FormSection`. The table retains its existing dialog actions and save behavior; consumer-provided form components own their form structure.

## Independent custom form submission

Set `formOwnsSubmit` with `formComponent` to let a custom form provide its own
submit control and validation. `formProps` passes ordinary props to the form;
the form emits `submit` with its payload and the table forwards it as
`form-submit`. The application owns the request, loading and error state; after
success it may call the exposed `closeDialog()` and refresh its data. Set
`formSubmitting` while saving to prevent accidental dismissal; `form-open`
lets the application reset previous errors when a new editor opens. The form
needs no table-specific injection or service. Without `formOwnsSubmit`, existing
custom forms and the built-in create/edit request flow remain unchanged.
