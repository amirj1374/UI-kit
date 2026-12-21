import { normalizeSearchText } from './normalize';
import type { NavEntry, NavIndex, NavNode, NavPermissionCheck } from './types';

const normalizePath = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path) || '/';

/**
 * Builds the visible navigation index from a node tree.
 *
 * - A node with a route is visible when `isAllowed(node.permission)` passes (no permission = public).
 * - A group (no route) is visible when at least one descendant is visible; empty groups disappear.
 * - Siblings are sorted by `order`, then definition order. Duplicate ids throw (ids are persisted).
 */
export function buildNavIndex(tree: NavNode[], isAllowed: NavPermissionCheck = () => true): NavIndex {
  const entries = new Map<string, NavEntry>();
  const routable: NavEntry[] = [];
  const byRoute = new Map<string, NavEntry>();
  const seen = new Set<string>();

  const sorted = (nodes: NavNode[]) =>
    nodes
      .map((node, index) => ({ node, index }))
      .sort((a, b) => (a.node.order ?? 0) - (b.node.order ?? 0) || a.index - b.index)
      .map(({ node }) => node);

  // Returns the visible entry ids created for `nodes`.
  const visit = (nodes: NavNode[], parent: NavEntry | null): string[] => {
    const visibleIds: string[] = [];
    for (const node of sorted(nodes)) {
      if (seen.has(node.id)) throw new Error(`Duplicate navigation id: ${node.id}`);
      seen.add(node.id);
      const allowedSelf = node.permission === undefined || isAllowed(node.permission, node);
      if (node.to && !allowedSelf) continue;
      if (!node.to && node.permission !== undefined && !allowedSelf) continue;

      const pathTitles = [...(parent?.pathTitles ?? []), node.title];
      const aliases = node.aliases ?? [];
      const entry: NavEntry = {
        id: node.id,
        title: node.title,
        to: node.to,
        icon: node.icon,
        aliases,
        parentId: parent?.id ?? null,
        ancestorIds: parent ? [...parent.ancestorIds, parent.id] : [],
        childIds: [],
        depth: parent ? parent.depth + 1 : 0,
        pathTitles,
        searchText: normalizeSearchText([node.title, ...aliases, pathTitles.join(' ')].join(' '))
      };
      // Register first so tree order (pre-order) is preserved for `routable`.
      entries.set(entry.id, entry);
      if (entry.to) routable.push(entry);
      entry.childIds = node.children?.length ? visit(node.children, entry) : [];

      if (!entry.to && entry.childIds.length === 0) {
        entries.delete(entry.id);
        continue;
      }
      if (entry.to && !byRoute.has(normalizePath(entry.to))) byRoute.set(normalizePath(entry.to), entry);
      visibleIds.push(entry.id);
    }
    return visibleIds;
  };

  const rootIds = visit(tree, null);
  const visibleRoutable = routable.filter((entry) => entries.has(entry.id));

  return {
    rootIds,
    entries,
    routable: visibleRoutable,
    get: (id) => entries.get(id),
    matchRoute(path) {
      const normalized = normalizePath(path.split(/[?#]/)[0]);
      const exact = byRoute.get(normalized);
      if (exact) return exact;
      let best: NavEntry | undefined;
      for (const [route, entry] of byRoute) {
        if (route !== '/' && normalized.startsWith(`${route}/`) && (!best || route.length > normalizePath(best.to!).length)) best = entry;
      }
      return best;
    },
    trail(id) {
      const entry = entries.get(id);
      if (!entry) return [];
      return [...entry.ancestorIds.map((ancestorId) => entries.get(ancestorId)!).filter(Boolean), entry];
    }
  };
}
