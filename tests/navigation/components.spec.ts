import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import AppCommandPalette from '@/components/navigation/AppCommandPalette.vue';
import AppNavPanel from '@/components/navigation/AppNavPanel.vue';
import AppNavBreadcrumbs from '@/components/navigation/AppNavBreadcrumbs.vue';
import { buildNavIndex, createNavHistory, type NavNode } from '@/navigation';
import { mountWithApp } from '../utils/mount';

const tree: NavNode[] = [
  { id: 'home', title: 'داشبورد', to: '/' },
  {
    id: 'loans',
    title: 'تسهیلات',
    children: [
      { id: 'loans.collateral', title: 'وثایق', aliases: ['collateral'], to: '/loans/collateral' },
      { id: 'loans.reports', title: 'گزارش‌ها', children: [{ id: 'loans.reports.overdue', title: 'معوقات', to: '/loans/reports/overdue' }] }
    ]
  }
];
const index = buildNavIndex(tree);
const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k)
  };
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('AppCommandPalette', () => {
  async function openPalette(history = createNavHistory({ scope: 't', storage: memoryStorage() })) {
    const mounted = mountWithApp(AppCommandPalette, { props: { modelValue: false, index, history }, attachTo: document.body });
    await mounted.router.push('/');
    await mounted.wrapper.setProps({ modelValue: true });
    await flushPromises();
    const input = document.querySelector('[data-test="command-palette-input"]') as HTMLInputElement;
    const type = async (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await flushPromises();
    };
    const key = async (value: string) => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }));
      await flushPromises();
    };
    const options = () => [...document.querySelectorAll('[role="option"]')] as HTMLElement[];
    return { ...mounted, input, type, key, options, history };
  }

  it('focuses the search field and shows a hint when there is nothing to show', async () => {
    const { input } = await openPalette();
    expect(document.activeElement).toBe(input);
    expect(document.body.textContent).toContain('نام منو، بخشی از مسیر آن');
  });

  it('searches with Arabic letters, shows full paths and a no-results state', async () => {
    const { type, options } = await openPalette();
    await type('معوقات');
    expect(options()).toHaveLength(1);
    expect(options()[0].textContent).toContain('تسهیلات ‹ گزارش‌ها');
    await type('تسهيلات معوقات'); // Arabic yeh (ي) in the query
    expect(options().map((option) => option.dataset.navId)).toEqual(['loans.reports.overdue']);
    await type('ناموجود');
    expect(document.querySelector('[role="status"]')?.textContent).toContain('ناموجود');
  });

  it('moves with arrow keys (wrapping), selects with Enter and navigates', async () => {
    const { type, key, input, router, wrapper } = await openPalette();
    await type('ا'); // matches several entries
    const count = document.querySelectorAll('[role="option"]').length;
    expect(count).toBeGreaterThan(1);
    expect(input.getAttribute('aria-activedescendant')).toMatch(/option-0$/);
    await key('ArrowDown');
    expect(input.getAttribute('aria-activedescendant')).toMatch(/option-1$/);
    await key('ArrowUp');
    await key('ArrowUp');
    expect(input.getAttribute('aria-activedescendant')).toMatch(new RegExp(`option-${count - 1}$`));

    await type('collateral');
    const push = vi.spyOn(router, 'push');
    await key('Enter');
    expect(push).toHaveBeenCalledWith('/loans/collateral');
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false]);
  });

  it('closes with Escape', async () => {
    const { key, wrapper } = await openPalette();
    await key('Escape');
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false]);
  });

  it('pins favorites from results and lists favorites/recents when the query is empty', async () => {
    const history = createNavHistory({ scope: 't2', storage: memoryStorage() });
    history.recordVisit('home');
    const { type, wrapper } = await openPalette(history);
    await type('وثایق');
    (document.querySelector('[data-test="command-palette-pin"]') as HTMLElement).click();
    expect(history.isFavorite('loans.collateral')).toBe(true);
    await type('');
    await nextTick();
    expect(document.body.textContent).toContain('علاقه‌مندی‌ها');
    expect(document.body.textContent).toContain('بازدیدهای اخیر');
    expect(wrapper.exists()).toBe(true);
  });
});

describe('AppNavPanel (expandable tree)', () => {
  async function mountPanel(props: Record<string, unknown>) {
    const mounted = mountWithApp(AppNavPanel, { props: { index, ...props } });
    await mounted.router.push('/');
    await flushPromises();
    return mounted;
  }
  const ids = (wrapper: { findAll: (s: string) => Array<{ attributes: (n: string) => string | undefined }> }) =>
    wrapper.findAll('[data-test="nav-tree"] [data-nav-id]').map((element) => element.attributes('data-nav-id'));

  it('shows modules and expands groups in place (aria-expanded)', async () => {
    const { wrapper } = await mountPanel({});
    expect(ids(wrapper)).toEqual(['home', 'loans']);
    await wrapper.find('[data-nav-id="loans"]').trigger('click');
    expect(wrapper.find('[data-nav-id="loans"]').attributes('aria-expanded')).toBe('true');
    expect(ids(wrapper)).toEqual(['home', 'loans', 'loans.collateral', 'loans.reports']);
    await wrapper.find('[data-nav-id="loans"]').trigger('click');
    expect(ids(wrapper)).toEqual(['home', 'loans']);
  });

  it('keeps the whole active hierarchy expanded, visible and highlighted', async () => {
    const { wrapper } = await mountPanel({ activeId: 'loans.reports.overdue' });
    expect(ids(wrapper)).toEqual(['home', 'loans', 'loans.collateral', 'loans.reports', 'loans.reports.overdue']);
    expect(wrapper.find('[aria-current="page"]').attributes('data-nav-id')).toBe('loans.reports.overdue');
    expect(wrapper.find('[data-nav-id="loans"]').classes()).toContain('app-nav-panel__item--ancestor');
    expect(wrapper.find('[data-nav-id="loans.reports"]').classes()).toContain('app-nav-panel__item--ancestor');
    expect(wrapper.find('[data-depth="2"]').exists()).toBe(true);
  });

  it('renders icons on nested groups and pages while retaining the default leaf marker', async () => {
    const icon = { template: '<svg data-test="nested-icon" />' };
    const iconIndex = buildNavIndex([
      {
        id: 'root',
        title: 'Root',
        children: [
          { id: 'group', title: 'Group', icon, children: [{ id: 'page', title: 'Page', to: '/page', icon }] },
          { id: 'plain', title: 'Plain', to: '/plain' }
        ]
      }
    ]);
    const { wrapper } = await mountPanel({ index: iconIndex, activeId: 'page' });
    expect(wrapper.find('[data-nav-id="group"] [data-test="nested-icon"]').exists()).toBe(true);
    expect(wrapper.find('[data-nav-id="page"] [data-test="nested-icon"]').exists()).toBe(true);
    expect(wrapper.find('[data-nav-id="plain"] .app-nav-panel__leaf-marker').exists()).toBe(true);
  });

  it('rail mode shows module icons only and asks the host to expand', async () => {
    const { wrapper } = await mountPanel({ rail: true });
    const items = wrapper.findAll('.app-nav-panel__rail-item');
    expect(items).toHaveLength(2);
    await items[1].trigger('click');
    expect(wrapper.emitted('expand')).toHaveLength(1);
  });

  it('reports the deepest visible level so the host can size the drawer', async () => {
    const { wrapper } = await mountPanel({});
    expect(wrapper.emitted('depth-change')?.at(-1)).toEqual([0]);
    await wrapper.find('[data-nav-id="loans"]').trigger('click');
    expect(wrapper.emitted('depth-change')?.at(-1)).toEqual([1]);
    await wrapper.find('[data-nav-id="loans.reports"]').trigger('click');
    expect(wrapper.emitted('depth-change')?.at(-1)).toEqual([2]);
    await wrapper.find('[data-nav-id="loans"]').trigger('click');
    expect(wrapper.emitted('depth-change')?.at(-1)).toEqual([0]);
  });

  it('shows an expand chevron only on parents, reflecting the expanded state', async () => {
    const { wrapper } = await mountPanel({});
    const loans = () => wrapper.find('[data-nav-id="loans"]');
    expect(wrapper.find('[data-nav-id="home"] [data-test="nav-chevron"]').exists()).toBe(false);
    expect(loans().find('[data-test="nav-chevron"]').classes()).not.toContain('app-nav-panel__chevron--open');
    await loans().trigger('click');
    expect(loans().attributes('aria-expanded')).toBe('true');
    expect(loans().find('[data-test="nav-chevron"]').classes()).toContain('app-nav-panel__chevron--open');
    expect(wrapper.find('[data-nav-id="loans.collateral"] [data-test="nav-chevron"]').exists()).toBe(false);
  });

  it('emits navigate for leaf links (lets a mobile drawer close)', async () => {
    const { wrapper } = await mountPanel({ activeId: 'loans.collateral' });
    await wrapper.find('[data-nav-id="loans.collateral"]').trigger('click');
    expect(wrapper.emitted('navigate')?.[0]?.[0]).toMatchObject({ id: 'loans.collateral' });
  });
});

describe('AppNavBreadcrumbs', () => {
  const deep = buildNavIndex([
    {
      id: 'a',
      title: 'ماژول',
      to: '/a',
      children: [
        {
          id: 'b',
          title: 'گروه',
          children: [
            {
              id: 'c',
              title: 'زیرگروه با عنوان بسیار طولانی برای آزمون کوتاه‌سازی برچسب',
              to: '/a/c',
              children: [{ id: 'd', title: 'بخش', children: [{ id: 'e', title: 'صفحه نهایی', to: '/a/c/d/e' }] }]
            }
          ]
        }
      ]
    }
  ]);
  async function mountCrumbs(props: Record<string, unknown>, uiKit = {}) {
    const mounted = mountWithApp(AppNavBreadcrumbs, { props, attachTo: document.body }, undefined, uiKit);
    await mounted.router.push('/');
    await flushPromises();
    return mounted;
  }

  it('shows short paths fully: ancestors as links/text and a distinct current page', async () => {
    const { wrapper } = await mountCrumbs({ trail: index.trail('loans.reports.overdue') });
    expect(wrapper.findAll('.app-nav-breadcrumbs__item').map((item) => item.text())).toEqual(['تسهیلات', 'گزارش‌ها', 'معوقات']);
    expect(wrapper.find('[aria-current="page"]').text()).toBe('معوقات');
    expect(wrapper.find('[data-test="breadcrumb-more"]').exists()).toBe(false);
    expect(wrapper.find('nav').attributes('dir')).toBe('rtl');
  });

  it('collapses deep paths and keeps hidden ancestors reachable through a menu', async () => {
    const { wrapper } = await mountCrumbs({ trail: deep.trail('e') });
    expect(wrapper.findAll('.app-nav-breadcrumbs__item').map((item) => item.text())).toEqual(['ماژول', '…', 'بخش', 'صفحه نهایی']);
    const more = wrapper.find('[data-test="breadcrumb-more"]');
    expect(more.attributes('aria-label')).toBe('نمایش 2 سطح پنهان');
    await more.trigger('click');
    await flushPromises();
    expect(document.body.textContent).toContain('گروه');
    expect(document.body.textContent).toContain('زیرگروه با عنوان بسیار طولانی');
    const truncated = deep.trail('c');
    expect(truncated.at(-1)?.title.length).toBeGreaterThan(30);
  });

  it('appends a deep-route title and links the menu entry above it', async () => {
    const { wrapper } = await mountCrumbs({ trail: index.trail('loans.collateral'), currentTitle: 'جزئیات وثیقه ۱۲' });
    expect(wrapper.find('a').text()).toBe('وثایق');
    expect(wrapper.find('[aria-current="page"]').text()).toBe('جزئیات وثیقه ۱۲');
    expect(wrapper.find('[aria-current="page"]').attributes('title')).toBe('جزئیات وثیقه ۱۲');
  });

  it('follows LTR locales', async () => {
    const { wrapper } = await mountCrumbs({ trail: index.trail('loans.collateral') }, { locale: 'en-US' });
    expect(wrapper.find('nav').attributes('dir')).toBe('ltr');
  });
});

describe('shortcut', () => {
  it('toggles with Ctrl+K and Cmd+K', async () => {
    const { useCommandPaletteShortcut } = await import('@/navigation');
    const open = ref(false);
    const { wrapper } = mountWithApp({ setup: () => (useCommandPaletteShortcut(open), () => null) });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    expect(open.value).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'K', metaKey: true }));
    expect(open.value).toBe(false);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }));
    expect(open.value).toBe(false);
    wrapper.unmount();
  });

  it('matches the physical K key on non-Latin layouts and prevents the browser default', async () => {
    const { isNavSearchShortcut, useCommandPaletteShortcut } = await import('@/navigation');
    // Persian layout: Ctrl+K reports key «ن» with code KeyK.
    const persian = new KeyboardEvent('keydown', { key: 'ن', code: 'KeyK', ctrlKey: true, cancelable: true });
    expect(isNavSearchShortcut(persian)).toBe(true);
    expect(isNavSearchShortcut(new KeyboardEvent('keydown', { key: 'K', code: 'KeyK', ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isNavSearchShortcut(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, altKey: true }))).toBe(false);
    expect(isNavSearchShortcut(new KeyboardEvent('keydown', { key: 'ن', code: 'KeyK' }))).toBe(false);

    const open = ref(false);
    const { wrapper } = mountWithApp({ setup: () => (useCommandPaletteShortcut(open), () => null) });
    window.dispatchEvent(persian);
    expect(open.value).toBe(true);
    expect(persian.defaultPrevented).toBe(true);
    wrapper.unmount();
    // Listener removed on unmount.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true }));
    expect(open.value).toBe(true);
  });
});
