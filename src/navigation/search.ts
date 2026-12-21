import { normalizeSearchText, tokenize } from './normalize';
import type { NavEntry, NavIndex } from './types';

export interface NavSearchResult {
  entry: NavEntry;
  score: number;
}

/**
 * Searches routable entries. Every query token must appear in the entry's title, aliases or path
 * (normalized for Persian/Arabic letters and digits). Ranking: exact title > title prefix >
 * title contains > alias/path only; shallower entries first on ties. Linear in the number of
 * entries — fine for thousands of menus.
 */
export function searchNav(index: NavIndex, query: string, limit = 30): NavSearchResult[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const phrase = tokens.join(' ');
  const results: NavSearchResult[] = [];

  for (const entry of index.routable) {
    if (!tokens.every((token) => entry.searchText.includes(token))) continue;
    const title = normalizeSearchText(entry.title);
    let score = 0;
    if (title === phrase) score += 100;
    else if (title.startsWith(phrase)) score += 60;
    else if (title.includes(phrase)) score += 40;
    score += tokens.filter((token) => title.includes(token)).length * 10;
    score -= entry.depth;
    results.push({ entry, score });
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}
