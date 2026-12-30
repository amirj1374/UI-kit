# CustomDataTableV2 verified behavior contract

This document describes the implementation protected by automated tests on the
`v2` line. It is a behavior record, not a proposed redesign.

## Status vocabulary

- **Tested**: exercised through the public component or package surface.
- **Partially tested**: a representative public path is protected; variants remain.
- **Supported, not fully tested**: present in source but not comprehensively exercised.
- **Not supported**: no working implementation exists in the current component.
- **Known defect**: deterministic behavior is preserved and called out for follow-up.

## Package and runtime contract

- **Tested:** `CustomDataTableV2` and `CustomDataTable` are package-root aliases of
  the same implementation. Neither name is deprecated.
- **Tested:** the packed consumer can typecheck and render both names without a
  private `src` import.
- Vue and Vuetify are peers. Install Vue Router if using route actions.
- The explicit axiosInstance overrides UiKitPlugin.tableClientKey in the current app, then the configured/global Axios fallback. tests/data-table-v2/defaults.spec.ts covers isolation, precedence, URL rejection, missing-resource handling and offline writes.
- `xlsx` is optional and dynamically imported only for client-side export.

## Data modes and requests

- **Tested local mode:** dataMode=client sorts the complete dataset before selecting a page. Replacing items clamps a now-invalid page. A mode change resets the page. Omission of dataMode retains the original renderer when an endpoint is present. Endpoint-free rows default to client paging and 480px height.
- **Tested remote mode:** the table issues `GET <apiResource>` on mount when
  `autoFetch` is true. With pagination enabled it sends `page` (zero-based) and
  `size`; the UI page is one-based.
- Query precedence is generated filters, `queryParams`, external criteria, then
  per-call query parameters. When external criteria is non-empty, generated
  filters are omitted.
- Paged responses use `data.content` and optional `data.page` metadata. Unpaged
  mode accepts an array, `{ content: [] }`, or a single object. Empty or malformed
  bodies normalize to no rows.
- **Verified:** each read has an independent controller identity.
  Only the latest active request may publish rows, pagination, loading, or error
  state. Older resolutions/rejections and post-unmount results are ignored.
  Scheduling invalidates active reads before debounce. Unmount and superseding reads abort the Axios signal, including scroll loads.

## Pagination, sorting, and filtering

- **Tested:** page changes convert one-based UI state to zero-based request
  parameters. `pageSize` resets the page to one. Only remote and legacy modes schedule a read for this change.
- **Current behavior:** initial requests omit sort. A selected column adds `sort=key,order` to server requests. Explicit server mode respects the API order and optional header sortKey. Only legacy mode also lets Vuetify sort the returned page.
- **Tested:** empty strings, `null`, and `undefined` are excluded from generated
  filters. Ordinary headers send `field=value`; headers with `filterOperators`
  send Spring-style keys such as `field.contains`. `in` arrays are comma joined.
- **Tested:** generated filter changes are debounced by 300 ms; explicit custom
  filter apply calls fetch immediately. A `filterAdapter` may replace generated
  criteria. External criteria can be set through `setCriteria`.
- **Verified:** text, number, false, zero, autocomplete, money, toggle, date,
  date-range, multiple values, empty-value exclusion, `equals`, `notEquals`,
  `contains`, `doesNotContain`, `in`, `specified`, `greaterThan`, `lessThan`,
  `greaterThanOrEqual`, and `lessThanOrEqual` are wired to requests. Gregorian
  server dates are converted to Jalali display values. `startsWith` and
  `endsWith` are unsupported because they are not public operators.

## Selection and grouping

- **Tested:** single/multiple toggling uses `uniqueKey` (including nested keys or
  a function), emits both `update:selectedItems` and `selection-change`, accepts
  external `selectedItems`, and exposes selection getters/clearing.
- **Verified:** bulk mode uses single radio-style selection unless `multiSelect`
  is also enabled, in which case bulk actions operate on several rows (since
  commit c345c7a). Group delete is the multi-row operation: it
  sends comma-separated configured entity keys, clears selection, and refreshes
  after success; failure preserves selection. Partial success is unsupported.
  Selection persistence is identity-based
  and bulk selections missing after refresh are removed.
- **Tested:** grouping accepts a field/function, renders sorted flat groups,
  exposes expand/collapse operations, and supports Enter/Space activation with
  `aria-expanded`/`aria-controls`. Nested grouping and group-level selection are
  not supported.

## Routing and CRUD

- **Tested:** route maps (or per-row route factories) interpolate `{field}` values
  and call the installed router. Missing fields stop navigation and show a
  message. Named route objects, route query construction, and navigation-failure
  handling are not supported.
- **Tested:** the generated create dialog posts to the resource and refreshes;
  delete uses the configured `uniqueKey`, deletes `resource/<key>`, and refreshes.
- **Verified:** edit state sends a full-body `PUT` for default IDs, custom string
  keys, numeric zero, and empty-string keys. Create/edit detection no longer
  depends on a truthy `id`; selection, delete, and bulk delete use `uniqueKey`.
  Custom form components remain supported but not fully verified.

### Mutation regression tests

See `tests/data-table-v2/mutation-safety.spec.ts`. Synchronous repeated clicks issue one write
for each built-in action. Failed writes unlock the dialog for retry. Group delete snapshots the row
collection and distinct keys, checks membership again at confirmation, and sends no request for
an empty, invalid or stale selection. This applies with or without bulkMode. Numeric zero is valid.
Each identifier is URL-encoded individually while the comma separator and existing endpoint stay intact.
The confirmation count uses distinct serialized identifiers. A local lock does not guarantee server
idempotency across tabs or independently retried HTTP requests.

## Infinite scroll and async states

- **Tested:** opt-in scroll loading increments the zero-based request page,
  appends rows, prevents concurrent loads, stops at `totalPages`, and preserves the
  current page after failure.
- **Tested:** initial/refresh loading sets `aria-busy`; successful completion
  clears it. Empty data uses Vuetify's configured no-data text.
- **Tested:** request failures render an assertive `role="alert"`; a later success
  clears the alert. UiErrorState retries the read. A failed refresh after a committed mutation reports the distinction.

## Export, download, and clipboard

- **Tested client export:** local/current rows are mapped to titled headers,
  booleans are localized, money totals are appended, and `xlsx.writeFile` receives
  the configured filename plus date. Missing `xlsx` throws a clear installation
  error from the export routine. **Verified:** a mocked missing module produces a
  visible accessible error, performs no download, and clears export loading.
- **Tested server export:** `GET exportUrl` receives filters/query/pagination,
  accepts base64 from a string or `data`/`file`/`content`, creates a Blob download,
  and revokes its object URL. Server export errors are logged; no error event is
  emitted.
- **Verified download:** the row field configured by `downloadLink` is fetched with
  credentials, downloaded through a temporary anchor, and cleaned up. Axios blob
  fallback, repeated downloads, missing Blob URL support, click failure, anchor
  removal, and URL revocation are covered. Content-Disposition filenames are not
  supported; filenames come from the URL. XML/small-error variants are partially
  verified.
- **Tested clipboard:** preview text uses `navigator.clipboard.writeText`, falling
  back to `document.execCommand('copy')` when necessary.

## Renderers, slots, emits, and exposed members

- **Tested:** headers, local/remote rows, formatter, custom renderer, conditional
  style, no-data content, and stable `uniqueKey` selection behavior.
- The only public named slot implemented by this component is
  `inline-filter-actions`, with `applyFilter`, `resetFilter`,
  `hasActiveFilters`, and `filterModel` slot props. Custom cells, headers, empty,
  loading, action, expanded-row, and dialog slots are **not supported**.
- Emits: `update:selectedItems`, `selection-change`.
- **Tested exposed members:** `fetchData`, `getItems`, `getSelectedItems`,
  `clearSelection`, `groupedItems`, `toggleGroup`, `expandAllGroups`,
  `collapseAllGroups`, `formModel`, `getFilters`, and `setCriteria`.

## Accessibility and browser boundaries

- The container exposes busy/live semantics; groups expose keyboard activation
  and expansion relationships; errors use an assertive alert. The table region,
  group controls, row/select-all controls, copy buttons, and owned CRUD dialogs
  have explicit accessible names.
- Export, download, clipboard, teleported dialogs, and scrolling are browser-only.
  Tests replace network, Blob URL, anchor, clipboard, timer, and viewport APIs and
  restore state between cases; no test uses a real network.

## Refactoring candidates (not implemented)

Response normalization, router decoupling,
explicit async-state slots, and separation of
data/CRUD/export controllers remain candidates for a later staged decomposition.

## Router, dialogs, and remaining browser limitations

- **Verified:** successful template navigation and missing parameters retain the
  established behavior. Rejected `router.push` promises are caught and surfaced
  through the existing alert/snackbar state. Unknown-route handling remains the
  consuming router's responsibility.
- **Partially verified:** create, edit, delete, and bulk-delete dialogs have
  accessible names and cancel behavior; teleported DOM is cleaned between tests.
  happy-dom cannot reliably prove initial focus, Escape behavior, or focus return,
  so those remain known real-browser verification gaps.

## Regression coverage for asynchronous operations

`tests/data-table-v2/read-lifecycle.spec.ts` covers signal propagation, isolation, pending timers and the debounce window. `mutation-safety.spec.ts` covers row changes, malformed keys, nested keys, encoded paths and the separate write/read outcomes. The additive result API is documented in [DataTable V2](DATA_TABLE_V2.md#read-lifecycle-and-row-identity).

## Source and ordering regressions

See [choosing dataMode](DATA_TABLE_V2.md#choosing-datamode) and tests/data-table-v2/modes-and-source.spec.ts. The tests drive column clicks, page and size changes, grouped and unpaged client data, mapped remote sorting, appended pages, source changes with automatic and manual loading, delayed reads and delayed mutations including switching back to the original URL.

## Rendering regression checks

The performance.spec.ts suite checks the 959/960 transition, selection, request count, a DOM size ceiling, key call counts on replacement, nested grouping and original dates in actions. Selection membership uses typed keys. Single-write checks also count serialized paths, where numeric and string IDs can collide. Preserve both checks. See [measurements](../development/BUILD_AND_RELEASE.md#performance-checks).

## Managed forms and mapped reads

See [editor selection](DATA_TABLE_V2.md#choosing-an-editor-and-read-contract). tests/data-table-v2/managed-form.spec.ts covers exclusion, validation, cancellation, stale writes and reads, zero edit keys, replacement, parent precedence, malformed results, recovery and incremental paging. The packed consumer also typechecks TableSubmitHandler and TableResponseMapper. The form-submit event remains the parent-owned path. A managed handler and this event must never both write for one click.

## Rendering and internal modules

The grouped and regular desktop renderers share TableValueCell. A cell gets its formatted value once per parent render and shares it between display, preview, tooltip and copy. A short value renders a plain span. A value estimated to overflow still gets a Vuetify tooltip. Column overrides, click propagation and full text in the preview are covered by value-cells.spec.ts and clipboard.spec.ts. Keep formatters pure. The header index preserves the first match for duplicate keys.

The internal paging, filter and row identity modules use the component's reactive source. They need no application registration. Request cancellation, lifecycle and the mutation lock stay on the table. Preserve request precedence when changing filters. Explicit criteria suppress generated filters, query parameters merge before external criteria, and a one-off read may supply additional parameters. The shared header helpers preserve legacy field flags, ref defaults and fallback on a throwing default.

### Grouping and file request counts

Path-based grouping preserves numeric zero and string '0' as distinct keys. Absent and null paths use the empty key. interactions.spec.ts checks the actual nested key membership across all four buckets, including a nonzero number.

Row downloads consume a successful fetch body once. Small-file checks read from the resulting Blob. A failed fetch can still use the configured Axios fallback. An XML fallback response or failed Axios request must never trigger a second Axios request just to obtain diagnostics. browser-failures.spec.ts covers the small file, XML, JSON and Blob errors, network failure and object URL cleanup. Avoid logging response bodies when adding diagnostics.

## AtlasTable regression checks

The atlas-forms.spec.ts suite checks per-action selection, zero edit keys, cancel without a write, filter apply and reset, read-only view, the stepper and pending submit lock. Wait for Vuetify field validation with flushPromises before checking requests. Keep the existing legacy editor and mutation-safety tests.

## Page observation

page-loaded is an observation of accepted server results, including an empty server page. UI page numbers start at one. Transport page numbers remain zero-based. Ignore stale responses before calling responseMapper. Invalid mapped totals preserve the rows without emitting page-loaded.

### Failed list reads

A current read failure preserves rows, totals and selection and emits `read-error`. The table shows one inline retry action with the text returned by the host via `UiKitPlugin.tableReadMessageKey`. For server paging, the counter and active page continue to describe the last successful response while the next read is pending or failed. A regular retry keeps the requested page, page size and sort. An infinite-scroll retry requests the failed page again. Cancelled and superseded requests leave current data intact.

## Replacement reads and retries (2.1.0)

- The retry button and exposed retry method replay the failed request parameters including one-off filters. A new read or a source switch invalidates that snapshot.
- If the server reports fewer pages than the requested page, the table requests the last valid page at most once under the same cancellation token. An empty dataset goes directly to page one with a zero count.
- Only the final successful result updates rows, count and page-loaded listeners. A failed correction keeps the last successful display. Retry uses the corrective cursor.
- Regression coverage lives in `tests/data-table-v2/search-recovery.spec.ts`.
