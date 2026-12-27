import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppNavMenuBar from '@/components/navigation/AppNavMenuBar.vue';
import { buildNavIndex, type NavNode } from '@/navigation';
import { mountWithApp } from '../utils/mount';

// Five levels: module › group › subgroup › section › page.
const tree: NavNode[] = [
  { id: 'home', title: 'داشبورد', to: '/' },
  {
    id: 'loans',
    title: 'تسهیلات',
    children: [
      { id: 'loans.list', title: 'فهرست تسهیلات', to: '/loans' },
      {
        id: 'loans.g',
        title: 'گروه عملیات',
        children: [
          {
            id: 'loans.g.s',
            title: 'زیرگروه عملیات بسیار طولانی برای آزمون شکستن خط در منوهای افقی',
            children: [
              {
                id: 'loans.g.s.x',
                title: 'بخش',
                children: [
                  { id: 'loans.g.s.x.p', title: 'صفحه نهایی', to: '/loans/g/s/x/p' },
                  { id: 'loans.g.s.x.q', title: 'صفحه دوم', to: '/loans/g/s/x/q' }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  { id: 'reports', title: 'گزارش‌ها', children: [{ id: 'reports.daily', title: 'روزانه', to: '/reports/daily' }] }
];
const index = buildNavIndex(tree);

async function mountBar(props: Record<string, unknown> = {}, uiKit = {}) {
  const mounted = mountWithApp(AppNavMenuBar, { props: { index, ...props }, attachTo: document.body }, undefined, uiKit);
  await mounted.router.push('/');
  await flushPromises();
  return mounted;
}
const byNav = (id: string, level?: number) =>
  document.querySelector<HTMLElement>(
    level === undefined ? `.app-nav-menubar__top[data-nav-id="${id}"]` : `[data-flyout-level="${level}"] [data-nav-id="${id}"]`
  )!;
const panelCount = () => document.querySelectorAll('[data-flyout-level]').length;
const key = async (element: HTMLElement, name: string) => {
  element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  await flushPromises();
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('AppNavMenuBar', () => {
  it('renders a menubar: modules open menus, leaf modules are links', async () => {
    await mountBar();
    expect(document.querySelector('[role="menubar"]')).not.toBeNull();
    expect(byNav('home').tagName).toBe('A');
    expect(byNav('home').getAttribute('href')).toBe('/');
    expect(byNav('loans').getAttribute('aria-haspopup')).toBe('menu');
    expect(byNav('loans').getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves modified clicks on page links to the browser', async () => {
    const { router } = await mountBar();
    const push = vi.spyOn(router, 'push');
    byNav('loans').click();
    await flushPromises();
    const link = byNav('loans.list', 0);
    let preventedByMenu = true;
    document.addEventListener(
      'click',
      (event) => {
        preventedByMenu = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true }
    );
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    expect(preventedByMenu).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it('opens every level by click without flattening, then navigates from a leaf', async () => {
    const { router } = await mountBar();
    const push = vi.spyOn(router, 'push');
    byNav('loans').click();
    await flushPromises();
    expect(byNav('loans').getAttribute('aria-expanded')).toBe('true');
    expect(byNav('loans.g', 0).getAttribute('aria-expanded')).toBe('false');
    byNav('loans.g', 0).click();
    await flushPromises();
    byNav('loans.g.s', 1).click();
    await flushPromises();
    byNav('loans.g.s.x', 2).click();
    await flushPromises();
    expect(panelCount()).toBe(4);
    expect(byNav('loans.g.s.x', 2).getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(byNav('loans.g.s.x', 2).getAttribute('aria-controls')!)?.getAttribute('role')).toBe('menu');
    // Leaf pages have no submenu indicator.
    expect(byNav('loans.g.s.x.p', 3).querySelector('.app-nav-menubar__chevron')).toBeNull();
    byNav('loans.g.s.x.p', 3).click();
    await flushPromises();
    expect(push).toHaveBeenCalledWith('/loans/g/s/x/p');
    expect(panelCount()).toBe(0);
  });

  it('collapsing a parent closes its deeper panels', async () => {
    await mountBar();
    byNav('loans').click();
    await flushPromises();
    byNav('loans.g', 0).click();
    await flushPromises();
    byNav('loans.g.s', 1).click();
    await flushPromises();
    byNav('loans.g', 0).click();
    await flushPromises();
    expect(panelCount()).toBe(1);
    byNav('loans').click();
    await flushPromises();
    expect(panelCount()).toBe(0);
  });

  it('supports the keyboard in RTL: ArrowLeft goes deeper, ArrowRight/Escape go back', async () => {
    await mountBar();
    byNav('loans').focus();
    await key(byNav('loans'), 'ArrowDown');
    expect(document.activeElement).toBe(byNav('loans.list', 0));
    await key(byNav('loans.list', 0), 'ArrowDown');
    expect(document.activeElement).toBe(byNav('loans.g', 0));
    await key(byNav('loans.g', 0), 'ArrowLeft');
    expect(document.activeElement).toBe(byNav('loans.g.s', 1));
    await key(byNav('loans.g.s', 1), 'Enter');
    expect(document.activeElement).toBe(byNav('loans.g.s.x', 2));
    await key(byNav('loans.g.s.x', 2), 'ArrowRight');
    expect(panelCount()).toBe(2);
    expect(document.activeElement).toBe(byNav('loans.g.s', 1));
    await key(byNav('loans.g.s', 1), 'Escape');
    expect(document.activeElement).toBe(byNav('loans.g', 0));
    await key(byNav('loans.g', 0), 'Escape');
    expect(panelCount()).toBe(0);
    expect(document.activeElement).toBe(byNav('loans'));
  });

  it('moves between modules with the reading-direction arrows (LTR: ArrowRight is forward)', async () => {
    await mountBar({}, { locale: 'en-US' });
    expect(document.querySelector('.app-nav-menubar')?.getAttribute('dir')).toBe('ltr');
    byNav('home').focus();
    await key(byNav('home'), 'ArrowRight');
    expect(document.activeElement).toBe(byNav('loans'));
    await key(byNav('loans'), 'Enter');
    expect(document.activeElement).toBe(byNav('loans.list', 0));
    await key(byNav('loans.list', 0), 'ArrowDown');
    await key(byNav('loans.g', 0), 'ArrowRight');
    expect(document.activeElement).toBe(byNav('loans.g.s', 1));
  });

  it('highlights the active page and its ancestors; extra modules go to a "more" menu', async () => {
    await mountBar({ activeId: 'loans.g.s.x.p', maxVisible: 2 });
    expect(byNav('loans').classList).toContain('app-nav-menubar__top--active');
    expect(byNav('reports')).toBeNull();
    expect(byNav('__more')).not.toBeNull();
    byNav('loans').click();
    await flushPromises();
    expect(byNav('loans.g', 0).classList).toContain('app-nav-menubar__row--ancestor');
    byNav('__more').click();
    await flushPromises();
    expect(byNav('reports', 0).getAttribute('aria-haspopup')).toBe('menu');
  });
});
