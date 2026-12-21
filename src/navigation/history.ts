import { ref, type Ref } from 'vue';
import type { NavIndex } from './types';

/**
 * Per-user favorites and recently visited pages.
 *
 * Stores only navigation **ids** (and a visit timestamp) — never titles, routes with parameters or
 * business data. Storage is keyed by a caller-supplied `scope` (e.g. a hashed user id plus the auth
 * mode), so users and DEMO sessions never share lists. Ids that no longer resolve in the current,
 * permission-filtered index are hidden (and dropped on the next write).
 */
export interface NavHistoryOptions {
  scope: string;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  maxFavorites?: number;
  maxRecents?: number;
}

interface StoredHistory {
  version: 1;
  favorites: string[];
  recents: Array<{ id: string; at: number }>;
}

const KEY_PREFIX = 'ui-kit:nav-history:v1:';

function safeStorage(storage?: NavHistoryOptions['storage']) {
  if (storage !== undefined) return storage;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function read(storage: NavHistoryOptions['storage'], key: string): StoredHistory {
  const empty: StoredHistory = { version: 1, favorites: [], recents: [] };
  try {
    const raw = storage?.getItem(key);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<StoredHistory>;
    return {
      version: 1,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites.filter((id) => typeof id === 'string') : [],
      recents: Array.isArray(parsed.recents)
        ? parsed.recents.filter((item) => item && typeof item.id === 'string' && typeof item.at === 'number')
        : []
    };
  } catch {
    return empty;
  }
}

export function createNavHistory(options: NavHistoryOptions) {
  const storage = safeStorage(options.storage);
  const key = `${KEY_PREFIX}${options.scope}`;
  const maxFavorites = options.maxFavorites ?? 20;
  const maxRecents = options.maxRecents ?? 10;
  const state: Ref<StoredHistory> = ref(read(storage, key));

  const persist = () => {
    try {
      storage?.setItem(key, JSON.stringify(state.value));
    } catch {
      // Storage full or blocked: keep the in-memory lists for this session.
    }
  };

  return {
    isFavorite: (id: string) => state.value.favorites.includes(id),
    toggleFavorite(id: string) {
      const favorites = state.value.favorites.filter((existing) => existing !== id);
      if (favorites.length === state.value.favorites.length) favorites.unshift(id);
      state.value = { ...state.value, favorites: favorites.slice(0, maxFavorites) };
      persist();
    },
    recordVisit(id: string, now = Date.now()) {
      const recents = [{ id, at: now }, ...state.value.recents.filter((item) => item.id !== id)].slice(0, maxRecents);
      state.value = { ...state.value, recents };
      persist();
    },
    /** Favorites that still resolve to a visible, routable entry. */
    favorites: (index: NavIndex) =>
      state.value.favorites.map((id) => index.get(id)).filter((entry) => entry?.to) as NonNullable<ReturnType<NavIndex['get']>>[],
    /** Recent visits (newest first) that still resolve to a visible, routable entry. */
    recents: (index: NavIndex) =>
      state.value.recents.map((item) => index.get(item.id)).filter((entry) => entry?.to) as NonNullable<ReturnType<NavIndex['get']>>[],
    clear() {
      state.value = { version: 1, favorites: [], recents: [] };
      storage?.removeItem(key);
    },
    storageKey: key
  };
}

export type NavHistory = ReturnType<typeof createNavHistory>;
