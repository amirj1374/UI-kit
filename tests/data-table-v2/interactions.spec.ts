import { describe, expect, it, vi } from 'vitest';
import { type FilterSlot, findActionButton, findTableRows, flushTable, mountDataTable } from './harness';

const items = [
  { code: 'a', name: 'Alpha', status: 'one' },
  { code: 'b', name: 'Beta', status: 'two' }
];

describe('CustomDataTableV2 selection and grouping', () => {
  it('selects by custom unique key and emits both public selection events', async () => {
    const { wrapper } = await mountDataTable({ props: { items, selectable: true, multiSelect: true, uniqueKey: 'code' } });
    await findTableRows(wrapper)[0].trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('update:selectedItems')?.at(-1)?.[0]).toEqual([items[0]]);
    expect(wrapper.emitted('selection-change')?.at(-1)?.[0]).toEqual([items[0]]);
    await findTableRows(wrapper)[0].trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('selection-change')?.at(-1)?.[0]).toEqual([]);
  });

  it('syncs selectedItems from the parent and clears through the exposed method', async () => {
    const { wrapper } = await mountDataTable({ props: { items, selectable: true, selectedItems: [items[1]], uniqueKey: 'code' } });
    expect(wrapper.vm.getSelectedItems()).toEqual([items[1]]);
    wrapper.vm.clearSelection();
    expect(wrapper.vm.getSelectedItems()).toEqual([]);
  });

  it('renders groups and toggles expansion by keyboard', async () => {
    vi.useFakeTimers();
    const { wrapper } = await mountDataTable({ props: { items, groupBy: 'status' } });
    const group = wrapper.find('[role="button"].group-header');
    expect(group.exists()).toBe(true);
    expect(group.attributes('aria-expanded')).toBe('false');
    await group.trigger('keydown', { key: 'Enter' });
    await vi.runAllTimersAsync();
    await flushTable();
    expect(group.attributes('aria-expanded')).toBe('true');
    vi.useRealTimers();
  });

  it('preserves expanded group state across local data refresh and supports Space collapse', async () => {
    vi.useFakeTimers();
    const { wrapper } = await mountDataTable({ props: { items, groupBy: (item: (typeof items)[number]) => item.status } });
    const group = wrapper.find('.group-header');
    await group.trigger('keydown', { key: 'Enter' });
    await vi.runAllTimersAsync();
    await wrapper.setProps({ items: [...items, { code: 'c', name: 'Gamma', status: 'one' }] });
    await flushTable();
    expect(wrapper.find('.group-header').attributes('aria-expanded')).toBe('true');
    await wrapper.find('.group-header').trigger('keydown', { key: ' ' });
    await vi.runAllTimersAsync();
    await flushTable();
    expect(wrapper.find('.group-header').attributes('aria-expanded')).toBe('false');
    vi.useRealTimers();
  });
});

describe('CustomDataTableV2 routing and extension points', () => {
  it('navigates route templates with row values', async () => {
    const { wrapper, router } = await mountDataTable({
      routes: [{ path: '/items/:code', component: { template: '<div />' } }],
      props: { items: [items[0]], routes: { details: '/items/{code}' }, uniqueKey: 'code' }
    });
    const button = findActionButton(wrapper, 'DETAILS');
    expect(button).toBeDefined();
    const push = vi.spyOn(router, 'push');
    await button!.trigger('click');
    await flushTable();
    expect(push).toHaveBeenCalledWith('/items/a');
  });

  it('does not navigate when a route template field is missing', async () => {
    const { wrapper, router } = await mountDataTable({ props: { items: [items[0]], routes: { details: '/items/{missing}' } } });
    await findActionButton(wrapper, 'DETAILS')!.trigger('click');
    await flushTable();
    expect(router.currentRoute.value.path).toBe('/');
  });

  it('catches rejected navigation and exposes an accessible error', async () => {
    const { wrapper, router } = await mountDataTable({ props: { items: [items[0]], routes: { details: '/items/{code}' } } });
    vi.spyOn(router, 'push').mockRejectedValueOnce(new Error('navigation failed'));
    await findActionButton(wrapper, 'DETAILS')!.trigger('click');
    await flushTable();
    expect(wrapper.find('[role="alert"]').text()).toContain('انتقال به صفحه ناموفق بود');
  });

  it('does not invoke disabled custom actions', async () => {
    const onClick = vi.fn();
    const { wrapper } = await mountDataTable({
      props: { items: [items[0]], customButtons: [{ label: 'Disabled', disabled: true, onClick }] }
    });
    const button = findActionButton(wrapper, 'Disabled')!;
    expect(button.attributes('disabled')).toBeDefined();
    await button.trigger('click');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('provides the documented inline filter slot props', async () => {
    const slot = vi.fn<(props: FilterSlot) => string>(() => 'slot-actions');
    const { wrapper } = await mountDataTable({ props: { inlineFilter: true }, slots: { 'inline-filter-actions': slot } });
    expect(wrapper.text()).toContain('slot-actions');
    const slotProps = slot.mock.calls[0][0];
    expect(slotProps.applyFilter).toEqual(expect.any(Function));
    expect(slotProps.resetFilter).toEqual(expect.any(Function));
    expect(slotProps.filterModel).toBeDefined();
  });
});

it('keeps numeric zero, string zero and missing nested group keys separate', async () => {
  const rows = [
    { id: 1, meta: { key: 0 } },
    { id: 2, meta: { key: '0' } },
    { id: 3, meta: { key: null } },
    { id: 4 },
    { id: 5, meta: { key: 1 } }
  ];
  const { wrapper } = await mountDataTable({ props: { items: rows, groupBy: 'meta.key' } });
  const groups = wrapper.vm.groupedItems;
  expect(groups).toHaveLength(4);
  for (const [key, ids] of [
    [0, [1]],
    ['0', [2]],
    ['', [3, 4]],
    [1, [5]]
  ] as const) {
    expect(groups.find((group) => group.groupKey === key)?.items.map((row) => row.id)).toEqual(ids);
  }
  wrapper.unmount();
});
