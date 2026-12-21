import { describe, expect, it } from 'vitest';
import { buildNavIndex, createNavHistory, normalizeSearchText, searchNav, type NavNode } from '@/navigation';

// Generic navigation core: one tree feeds sidebar, palette, favorites/recents and breadcrumbs.

const tree: NavNode[] = [
  { id: 'home', title: 'داشبورد', to: '/', order: 0 },
  {
    id: 'loans',
    title: 'تسهیلات',
    order: 2,
    children: [
      { id: 'loans.collateral', title: 'وثایق', aliases: ['collateral', 'وثیقه'], to: '/loans/collateral' },
      { id: 'loans.secret', title: 'گزارش محرمانه', to: '/loans/secret', permission: 'loans:secret' },
      {
        id: 'loans.reports',
        title: 'گزارش‌ها',
        children: [{ id: 'loans.reports.overdue', title: 'معوقات ۱۴۰۳', to: '/loans/reports/overdue' }]
      }
    ]
  },
  { id: 'cards', title: 'کارت', order: 1, children: [{ id: 'cards.hidden', title: 'صدور', to: '/cards/issue', permission: 'cards:issue' }] }
];

const allow = (granted: string[]) => (permission: unknown) => granted.includes(String(permission));

/** Large synthetic tree: 8 modules × 8 groups × 20 pages (+ group/module nodes) ≈ 1,350 nodes. */
function largeTree(): NavNode[] {
  return Array.from({ length: 8 }, (_, m) => ({
    id: `m${m}`,
    title: `ماژول ${m}`,
    children: Array.from({ length: 8 }, (_, g) => ({
      id: `m${m}.g${g}`,
      title: `گروه ${m}-${g}`,
      children: Array.from({ length: 20 }, (_, p) => ({
        id: `m${m}.g${g}.p${p}`,
        title: `صفحه ${m}-${g}-${p}`,
        to: `/m${m}/g${g}/p${p}`,
        aliases: [`legacy-${m}${g}${p}`]
      }))
    }))
  }));
}

describe('buildNavIndex', () => {
  it('orders siblings, resolves hierarchy and paths', () => {
    const index = buildNavIndex(tree, allow([]));
    expect(index.rootIds).toEqual(['home', 'loans']); // "cards" has no visible child
    const overdue = index.get('loans.reports.overdue')!;
    expect(overdue.ancestorIds).toEqual(['loans', 'loans.reports']);
    expect(overdue.pathTitles).toEqual(['تسهیلات', 'گزارش‌ها', 'معوقات ۱۴۰۳']);
    expect(overdue.depth).toBe(2);
  });

  it('filters by permission and drops groups left empty', () => {
    expect(buildNavIndex(tree, allow([])).get('loans.secret')).toBeUndefined();
    expect(buildNavIndex(tree, allow([])).get('cards')).toBeUndefined();
    const granted = buildNavIndex(tree, allow(['loans:secret', 'cards:issue']));
    expect(granted.get('loans.secret')).toBeDefined();
    expect(granted.rootIds).toEqual(['home', 'cards', 'loans']);
  });

  it('rejects duplicate ids (they are persisted in favorites/recents)', () => {
    expect(() =>
      buildNavIndex([
        { id: 'a', title: 'A', to: '/a' },
        { id: 'a', title: 'B', to: '/b' }
      ])
    ).toThrow(/Duplicate/);
  });

  it('matches routes exactly, then by the longest parent path, and builds trails', () => {
    const index = buildNavIndex(tree, allow([]));
    expect(index.matchRoute('/loans/collateral')?.id).toBe('loans.collateral');
    expect(index.matchRoute('/loans/collateral/123/edit?tab=2')?.id).toBe('loans.collateral');
    expect(index.matchRoute('/unknown')).toBeUndefined();
    expect(index.matchRoute('/')?.id).toBe('home');
    expect(index.trail('loans.reports.overdue').map((entry) => entry.id)).toEqual(['loans', 'loans.reports', 'loans.reports.overdue']);
  });
});

describe('normalizeSearchText', () => {
  it('unifies Arabic/Persian letters, digits, ZWNJ and diacritics', () => {
    expect(normalizeSearchText('كارت')).toBe(normalizeSearchText('کارت'));
    expect(normalizeSearchText('مديريت')).toBe(normalizeSearchText('مدیریت'));
    expect(normalizeSearchText('۱۴۰۳')).toBe('1403');
    expect(normalizeSearchText('١٤٠٣')).toBe('1403');
    expect(normalizeSearchText('گزارش‌ها')).toBe('گزارش ها');
    expect(normalizeSearchText('وَثیقه')).toBe('وثیقه');
  });
});

describe('searchNav', () => {
  const index = buildNavIndex(tree, allow([]));

  it('finds by title, alias and path, ignoring letter/digit variants', () => {
    expect(searchNav(index, 'وثایق').map((r) => r.entry.id)).toEqual(['loans.collateral']);
    expect(searchNav(index, 'collateral').map((r) => r.entry.id)).toEqual(['loans.collateral']);
    expect(searchNav(index, 'تسهيلات معوقات').map((r) => r.entry.id)).toEqual(['loans.reports.overdue']);
    expect(searchNav(index, 'معوقات 1403').map((r) => r.entry.id)).toEqual(['loans.reports.overdue']);
    expect(searchNav(index, 'xyz-not-a-menu')).toEqual([]);
  });

  it('never returns entries the user may not see', () => {
    expect(searchNav(index, 'محرمانه')).toEqual([]);
  });

  it('stays fast and ranked on a large tree', () => {
    const big = buildNavIndex(largeTree());
    expect(big.routable).toHaveLength(8 * 8 * 20);
    const started = performance.now();
    for (let i = 0; i < 50; i++) searchNav(big, `صفحه ${i % 8}`);
    expect((performance.now() - started) / 50).toBeLessThan(15);
    expect(searchNav(big, 'legacy-345')[0].entry.id).toBe('m3.g4.p5');
    expect(searchNav(big, 'صفحه 3-4-5')[0].entry.id).toBe('m3.g4.p5');
  });
});

describe('createNavHistory', () => {
  const memoryStorage = () => {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
      data
    };
  };
  const index = buildNavIndex(tree, allow([]));

  it('pins/unpins favorites and deduplicates recents with limits', () => {
    const history = createNavHistory({ scope: 'user-a', storage: memoryStorage(), maxRecents: 3 });
    history.toggleFavorite('loans.collateral');
    expect(history.isFavorite('loans.collateral')).toBe(true);
    history.toggleFavorite('loans.collateral');
    expect(history.isFavorite('loans.collateral')).toBe(false);

    for (const id of ['home', 'loans.collateral', 'home', 'loans.reports.overdue', 'loans.collateral']) history.recordVisit(id);
    expect(history.recents(index).map((entry) => entry.id)).toEqual(['loans.collateral', 'loans.reports.overdue', 'home']);
    history.recordVisit('m0'); // unknown id: stored, but never shown
    expect(history.recents(index)).toHaveLength(2);
  });

  it('isolates scopes (users, DEMO) and stores only ids', () => {
    const storage = memoryStorage();
    createNavHistory({ scope: 'keycloak:userA', storage }).toggleFavorite('loans.collateral');
    expect(createNavHistory({ scope: 'demo:demo-user', storage }).favorites(index)).toEqual([]);
    expect(
      createNavHistory({ scope: 'keycloak:userA', storage })
        .favorites(index)
        .map((entry) => entry.id)
    ).toEqual(['loans.collateral']);
    const stored = [...storage.data.values()].join('');
    expect(stored).not.toContain('وثایق');
    expect(stored).not.toContain('/loans');
  });

  it('hides entries the user lost access to and survives corrupt storage', () => {
    const storage = memoryStorage();
    const history = createNavHistory({ scope: 's', storage });
    history.toggleFavorite('loans.secret');
    expect(history.favorites(buildNavIndex(tree, allow(['loans:secret'])))).toHaveLength(1);
    expect(history.favorites(buildNavIndex(tree, allow([])))).toHaveLength(0);

    storage.setItem(history.storageKey, '{not json');
    expect(createNavHistory({ scope: 's', storage }).favorites(index)).toEqual([]);
  });
});
