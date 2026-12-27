# Navigation contract

Import navigation components and helpers from `@amirjalili1374/ui-kit`. Consumers own route registration, authorization policy, authentication, and menu content. UI navigation visibility does not replace route guards or backend authorization.

## Inputs and ownership

Build one `NavIndex` with `buildNavIndex(tree, isAllowed)` and pass it to the navigation surfaces. Use stable, unique node IDs, including across releases that reuse stored favorites. Supply translated titles and optional search aliases. Provide an explicit permission evaluator for protected trees. The default evaluator allows entries. Keep the route guard in the consumer.

| Surface | Contract |
|---|---|
| `AppNavPanel` | Expands a tree in place, exposes its current item, and emits `depth-change` for consumer sizing. The consumer owns the drawer, breakpoints and overlay lifecycle. |
| `AppNavMenuBar` | Renders a keyboard-operable menubar with cascading submenus. The active item and its ancestors are highlighted. Positioning and directional arrows follow the UI direction and viewport. |
| `AppNavSearch` | Inline search from the shared index. When hidden, it can emit `request-palette` for the consumer's compact search. |
| `AppCommandPalette` | Dialog controlled by `v-model`. Consumers can open it with a compact button or shortcut. Avoid installing multiple shortcut handlers on the same layout. |
| `AppNavBreadcrumbs` | Renders the active trail supplied by the consumer and collapses long trails. The current item is marked as the current page. |

`searchNav` normalizes Persian and Arabic characters and digits. The Ctrl/Cmd+K matcher uses the physical K key and excludes IME composition and extra modifiers. `createNavHistory` stores node IDs and timestamps. Choose a consumer- and session-scoped storage key and use the current index to resolve visible entries.

The sidebar renders an optional node icon at every depth; nested icons use a compact size. Nodes without an icon retain the default marker.

Menubar page links preserve the browser?s native modified-click behavior (Ctrl/Cmd-click, Shift-click and middle-click). Ordinary clicks use the router.

## Verification

Run the tests in `tests/navigation/`. In a consumer, test keyboard opening, selection, dismissal and focus return. Check active branches, the compact search and drawer at the real viewport width, RTL and LTR arrows, long labels and contrasting sidebar/header themes. Frontend-Base's own navigation guide documents its demo fixture and responsive breakpoints.
