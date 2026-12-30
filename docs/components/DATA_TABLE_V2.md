# AtlasTable

AtlasTable, CustomDataTable and CustomDataTableV2 are named exports of the same component. Existing imports remain valid.

## Minimal tables

Prefer AtlasTable for new pages. The exported DataTableProps is the single source for the component and its DataTableV2Props alias. Header also defines autocomplete properties. Use showPagination and pageSize. The old pagination property remains accepted for compatibility and is deprecated.

~~~vue
<CustomDataTable :headers="headers" :items="rows" data-mode="client" />
<CustomDataTable :headers="headers" api-resource="/examples" data-mode="server" />
~~~

With no endpoint and no mode, rows use the client renderer. No automatic GET runs by default. Local selection, sorting and pagination stay inside the table. For local editing use a managed handler that updates the parent items. A successful local handler skips refresh. An explicit read, automatic remote load or built-in network write needs a nonblank apiResource. Otherwise the table reports a configuration error without issuing that request. Use a separate exportUrl only when you want a remote export. For purely local data keep filtering in the parent and omit remote actions.

In an application with an API client, call app.provide(UiKitPlugin.tableClientKey, client) before mounting. Per-table axiosInstance wins, followed by that application client, then the existing configured or default Axios fallback. Use API paths for injected clients. A row download URL does not inherit the application client. See [HTTP utilities](../utils/HTTP.md).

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
  CustomDataTableV2.vue      # public props/events, dialogs and request coordination
  useTablePaging.ts          # local ordering and page window, remote counters
  useRowIdentity.ts          # nested keys, membership and write snapshots
  useTableFilters.ts         # filter models and shared list/append/export parameters
  components/                # DataTableFilterFields and TableValueCell
  headerFieldUtils.ts
  computeActionColumnWidth.ts
```

Install Vue Router for route actions. Plain tables can render without installing the router. Client-side Excel export dynamically loads
the optional `xlsx` package and reports a clear error if the feature is invoked
without it.

With an API resource and no dataMode the original behavior applies. A selected column sends `sort=key,asc` or `sort=key,desc` and Vuetify can also sort the page locally. Choose an explicit mode below for a single owner of sorting and pagination.
A read error renders an accessible alert with a retry action.

See **[DATA_TABLE_V2_BEHAVIOR_CONTRACT.md](./DATA_TABLE_V2_BEHAVIOR_CONTRACT.md)**
for the tested contract and explicit remaining limitations.

Further decomposition is intentionally deferred until integration coverage exists.
Compatibility work must preserve both public export names.

Read failures display a single accessible retry row above existing data or in place of the no-data message.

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

## Mutation safety

The table serializes built-in create, update, single delete and group delete per instance.
The confirmation and cancel buttons stay disabled during the write. A failed write leaves the
dialog available for retry. The lock includes the refresh following a successful write.
Custom forms using `formOwnsSubmit` still delegate persistence to the parent via `form-submit`.
The parent guards duplicate submissions and supplies `formSubmitting`.

Group delete requires a nonempty selection present in the current rows. Replacing rows or changing
the selected keys invalidates an open confirmation and displays `selectionChanged`. Confirm again
after reviewing the selection. Use stable finite numeric keys or nonblank comma-free strings.
The server must independently validate the selection and authorize each operation.

## Read lifecycle and row identity

Each table has its own read controller. A new read or a scheduled filter/page change invalidates the preceding request immediately. The 300 ms delay only defers the next network call. The HTTP client should forward the optional Axios signal. Late responses are ignored even when cancellation is unsupported. Unmount clears timers and aborts active reads. Writes are never aborted by this mechanism.

- Existing `await table.fetchData(params)` keeps its void contract and inline errors.
- `await table.fetchWithResult(params)` returns a status of `success`, `error` (with the original error), `cancelled` or `stale`. A stale result was superseded. Only a current error should prompt a retry.
- A committed table write followed by a failed GET displays a localized explanation. The inline retry runs GET only. Never resubmit the write merely because the list failed.
- Use a stable, unique, finite number or nonblank string for the entity key. Zero works. A single DELETE encodes one path segment, rejects dot segments and ambiguous or missing keys. The editor checks the original key against the outgoing model. The existing empty custom string edit key remains supported for body-only PUT compatibility.
- Changing the row collection or resource invalidates pending row operations. The table resets its state when the endpoint, client or data mode changes. Parent-owned forms keep their payload contract and must enforce their own submission and identity rules. Concurrent edits on the server still require backend version checks.

## Choosing dataMode

| dataMode | Data supplied | Sort and pagination |
|---|---|---|
| omitted | Existing applications | Legacy behavior, including the existing default automatic load |
| client | Complete list via items | Stable locale-aware sort over all rows, then local slicing. No GET on sort, page or page-size changes |
| server | A page returned by the API | The server orders and pages. The renderer does not reorder or slice a second time |

```vue
<CustomDataTableV2
  data-mode="client" api-resource="/items" :height="360"
  :headers="headers" :items="allRows" :page-size="25"
/>
<CustomDataTableV2
  data-mode="server" api-resource="/items" :height="360"
  :headers="[{ title: 'Name', key: 'name', sortKey: 'person.fullName', sortable: true }]"
  :axios-instance="http"
/>
```

Client mode defaults to no automatic load. Explicit autoFetch or manual refresh requests a full list without table-generated sort, page or size. Return an array or a complete content list. A paginated backend should use server mode. Client mode still supports explicit reads, filter application, export and CRUD. For fully offline data let the parent filter items and omit remote actions. Numbers sort numerically, text uses the current locale with numeric collation, nested keys use dotted paths and missing values stay last. Grouping and mobile cards consume the same page. getItems returns the full loaded list. Select-all applies to the visible client page and preserves selections on other pages.

Server mode sends zero-based page and size when pagination is enabled. A selected header adds sort=field,asc or sort=field,desc. The optional header sortKey maps the UI key to an API field. Keep the mapping in application code. Clearing the sort removes the table-generated parameter. Sorting resets the page to one. With autoFetch disabled the initial and source-change reads are manual. Explicit page and sort actions still request data. Use showPagination=false for unpaged responses. Infinite scroll appends without slicing the accumulated list.

## Changing the source at runtime

Changing apiResource, axiosInstance or dataMode invalidates the previous read and debounce timer. Keep the Axios instance stable across ordinary parent renders. The table closes row dialogs, clears stale rows on endpoint/client changes, resets selection, filters, criteria, sort, errors and page, then reads the new source once when automatic loading is enabled. Supply a replacement items array when changing sources with local rows. queryParams and setCriteria remain query inputs, not source identity.

Writes already sent continue on the original service. Their late completion cannot close a new editor, unlock another write, append rows or trigger a refresh on the new source. Revisit and refresh the original source to check its outcome. Parent-owned form submissions must scope their own callbacks to their source.

## Rendering and row ownership

Below 960 CSS pixels the default ungrouped view mounts cards only. At 960 and above it mounts the table only. Disable mobileCardView to keep a table at all widths. Grouped rendering stays separate. Keep durable state in the parent because a viewport transition remounts cell content. Use client pagination for bounded DOM size when supplying a complete list.

Treat rows as read-only. Server rows without date conversions retain their identity. A converted row is a shallow copy and custom actions receive its source record. Use a stable uniqueKey across replacements. Grouping observes membership and fields read by groupBy. Avoid side effects in key functions.

## Choosing an editor and read contract

Both table names share the same implementation. Pass headers and supply apiResource for remote operations. The default height is 480 pixels. Only configure actions supported by the endpoint.

| Editor | Who submits | Who saves and refreshes |
|---|---|---|
| Generated from headers | Table button | Built-in POST or PUT |
| formComponent with modelValue and update:modelValue | Table button | Built-in POST or PUT |
| formComponent with submitHandler | Form emits submit | Handler writes, table closes and refreshes |
| formComponent with formOwnsSubmit | Form emits submit | Parent listens to form-submit and owns the whole operation |

Use one owner. For backward compatibility formOwnsSubmit wins if both options are present. A handler without formComponent does not replace built-in CRUD.

~~~vue
<CustomDataTable
  api-resource="/examples"
  :axios-instance="client"
  :headers="headers"
  :height="480"
  data-mode="client"
  :auto-fetch="true"
  :actions="['create']"
  :response-mapper="parseList"
  :form-component="Editor"
  :form-props="{ choices }"
  :submit-handler="submit"
/>
~~~

Define stable functions in setup or a service. A new responseMapper reference resets the source just like a new transport. The synchronous mapper receives the response body after stale reads are excluded. Return an array or an object with content for a complete list. For paged server reads including infinite scroll return content and page with number, size, totalElements and totalPages. Validate your own row schema in the mapper. Throw on invalid data. Retry for an append requests that same page. This mapper does not apply to exports or write responses.

A TableSubmitHandler receives the emitted payload and an action context. For edit, use the captured context.key as identity, validate the payload and build the appropriate request. The form owns validation and serialization, including date conversion. This path does not run the generated editor transformations.

~~~ts
const submit: TableSubmitHandler = async (payload, context) => {
  const saved = await service.persist(payload, context)
  return saved === true ? true : { formError: messages.saveFailed }
}
~~~

Only true closes the editor and starts a list read. Return false for a generic error, { formError, fieldErrors } for displayable messages or 'cancelled' to keep the draft silently. Unexpected throws are reported with a generic user message. The table supplies loading, formError and fieldErrors to the editor, overriding those keys in formProps. Do not fetch or close the dialog inside the handler. A failed refresh is a read error after a committed write and retry runs GET only. Switching source or unmounting ignores late results without undoing a submitted write.

### Managed editor feedback

Declare loading, formError and fieldErrors (Record<string, string[]>) as editor props, especially on multi-root Vue components. Otherwise Vue may warn about extraneous attributes. Keep a local copy for dismissing a single field error on edit. Preserve sibling feedback and replace local errors on the next response. A leaving message node can remain in the DOM during its transition. The managed submit contract and the parent-owned event path are unchanged.

## Adaptive forms by action

Enable buttons with actions as before. Configure each dialog independently. Configuring a dialog alone does not grant or enable an action.

~~~vue
<AtlasTable
  :headers="headers"
  :api-resource="url"
  :actions="['create', 'edit', 'filter', 'view']"
  :create-form="{ component: Editor, title: labels.add, size: 'md' }"
  :edit-form="{ component: Editor, title: labels.edit, size: 'lg' }"
  :filter-form="{ component: Search, title: labels.filters, size: 'sm' }"
  :view-form="{ component: Details, title: labels.details, size: 'full' }"
/>
~~~

TableFormConfig accepts component, title, size and props. Reuse an editor or supply separate components. Sizes sm, md, lg and xl cap width at 480, 720, 960 and 1200 px. Full uses the fullscreen dialog. A configured form defaults to md. Unconfigured editors and filters keep their 1400 and 1600 px caps.

- Each custom component owns one AppForm with one or more FormSection children. See [Adaptive Form](ADAPTIVE_FORM.md). The dialog supplies the heading and actions through the default footer. Avoid another footer unless deliberately replacing the actions slot.
- Create and edit resolve the action component first, then formComponent, then generated controls. Action props override formProps. Emit submit after validation. For built-in CRUD, keep v-model current because the table saves the model. With submitHandler the emitted payload is used. Parent-owned formOwnsSubmit keeps precedence.
- Custom filters receive v-model and emit apply with the complete criteria from AppForm submit. The fallback is filterComponent, then generated controls. The generated filter retains automatic reads. Closing a filter does not undo an already applied read. Inline filters keep their slot and render no default footer.
- A viewForm requires a component, receives the row as modelValue and takes precedence over the view route. Render display-only content. The row copy is shallow. Never mutate nested data. Without viewForm, view keeps its route.
- The legacy formComponent path keeps table-owned buttons for field-only editors. Existing custom components are not wrapped in an extra form.

## Table appearance and action placement

The table uses the active Vuetify surface, foreground and primary colors. The Premium dark shell supplies its own table surface. Sticky headers highlight the sorted column. The toolbar and built-in row controls use decorative SVG icons with localized text labels. Keep names in the message catalog and avoid selectors based on emoji.

Create, filter and manual search are toolbar actions. They do not reserve a row column or extra width. Edit, delete, view, routes, downloads and custom actions still use the actions column or the mobile card controls. Bulk mode keeps its selection toolbar. The page range and active page are visible even on a single page. VPagination still owns navigation and the existing page event. No migration or additional props are required.

Regression checks live in rendering.spec.ts, computeActionColumnWidth.spec.ts and modes-and-source.spec.ts. Verify light and dark surfaces, keyboard focus, a narrow mobile viewport, and a final partial page.

## Export loading

AtlasTable keeps its public props and events. Client export loads the workbook writer and xlsx concurrently after checking for rows. The table rechecks the source version before writing. Server export continues to use the configured endpoint without loading either client dependency. See tests/data-table-v2/client-export.spec.ts and excel-roundtrip.spec.ts.

## Accepted pages and forms (A1–A9)

Import AtlasTable directly. Existing component names remain available. Register the application HTTP client with UiKitPlugin.tableClientKey. For a different response envelope, keep one stable responseMapper reference. The mapper runs only for current reads and returns an array for local data or { content, page: { totalElements, totalPages } } for paged responses. The service number and size fields are optional on mapped pages.

The page-loaded event carries TablePageLoaded with a one-based UI page, totalPages, totalElements and appended. It follows application of a valid current server page. Infinite scroll emits appended=true after merging rows. Local slicing, cancelled reads, stale responses and invalid mapped pages do not emit it. Observe the event for metadata without starting a second fetch.

Use TableSubmitHandler and TableSubmitResult for custom persistence. Pass a fieldErrors map and an optional formError for validation failures. Only retry the GET after a successful mutation. See tests/data-table-v2/managed-form.spec.ts.

### Failed list reads

A current read failure preserves rows, totals and selection and emits `read-error`. The table shows one inline retry action with the text returned by the host via `UiKitPlugin.tableReadMessageKey`. A regular retry keeps the page and sort. An infinite-scroll retry requests the failed page again. Cancelled and superseded requests leave current data intact.

## Lazy route example

~~~ts
import { AtlasTable, type Header } from '@amirjalili1374/ui-kit/table';
import '@amirjalili1374/ui-kit/styles/table.css';
~~~

Use this pair with shell.css. Handle read-error only for additional observation. Retry is built in. The page-loaded event carries page, totalPages, totalElements and appended for successful current paged reads.

## Server search and recovery (2.1.0)

Use a component ref for server reads. Await `search({ 'title.equals': title })` to replace external criteria and load page one immediately. Pass API keys directly. The inline filter adapter handles the inline model separately. Use `refresh()` to read the current page with active filters. A one-off argument to `fetchData(params)` applies only to that read and its retries. Use `retry()` after a failed read to replay it. Use `resetSearch()` to clear external criteria, inline values and operators and reload page one. Fixed `queryParams` survive a reset. The low-level `setCriteria` remains available for composition.

A single-page picker can clear its unconfirmed selection on `read-start` and check membership in `getItems()` before accepting a row. The event signals entry into a replacement load, including its debounce period. The table keeps its existing cross-page selection policy.
