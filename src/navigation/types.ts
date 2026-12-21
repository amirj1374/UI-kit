/**
 * Generic navigation metadata. One tree of `NavNode`s feeds the sidebar, command palette,
 * favorites/recents and breadcrumbs. Applications own the definitions and the meaning of
 * `permission`; UI Kit only passes it to the `isAllowed` callback the application supplies.
 */
export interface NavNode {
  /** Stable, unique id (persisted for favorites/recents — never reuse an id for another page). */
  id: string;
  title: string;
  /** Route path. Nodes without a route are groups (they only contain children). */
  to?: string;
  /** Icon component or icon string, rendered by the consumer's icon set. */
  icon?: unknown;
  /** Extra search terms (synonyms, legacy WPF names, abbreviations). */
  aliases?: string[];
  /** Display order among siblings (lower first; ties keep definition order). */
  order?: number;
  /** Opaque permission requirement interpreted by the application's `isAllowed`. */
  permission?: unknown;
  children?: NavNode[];
}

/** A visible node with resolved hierarchy, as produced by `buildNavIndex`. */
export interface NavEntry {
  id: string;
  title: string;
  to?: string;
  icon?: unknown;
  aliases: string[];
  parentId: string | null;
  /** Ancestor ids from the root down to (not including) this entry. */
  ancestorIds: string[];
  /** Visible child ids, ordered. */
  childIds: string[];
  depth: number;
  /** Titles from the root down to this entry ("Module › Group › Page"). */
  pathTitles: string[];
  /** Pre-normalized search text (title, aliases, path). */
  searchText: string;
}

export interface NavIndex {
  rootIds: string[];
  entries: ReadonlyMap<string, NavEntry>;
  get(id: string): NavEntry | undefined;
  /** Visible entries with a route, in tree order. */
  routable: NavEntry[];
  /** Entry for a route path (exact, then the longest parent path on a segment boundary). */
  matchRoute(path: string): NavEntry | undefined;
  /** Ancestors + the entry itself, root first. */
  trail(id: string): NavEntry[];
}

export type NavPermissionCheck = (permission: unknown, node: NavNode) => boolean;
