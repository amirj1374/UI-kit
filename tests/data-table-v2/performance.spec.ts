import { defineComponent, markRaw, nextTick, ref, toRaw } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { useTableSelection } from '@/composables/useTableSelection';
import { createAxiosMock, createPaginatedResponse, findActionButton, flushTable, mountDataTable } from './harness';

function resize(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.dispatchEvent(new Event('resize'));
  return flushTable();
}

describe('table performance contracts', () => {
  it('mounts a single presentation at the breakpoint without refetching or losing selection', async () => {
    const initial = window.innerWidth;
    try {
      await resize(960);
      const items = Array.from({ length: 100 }, (_, id) => ({ id, name: String(id) }));
      const { wrapper, axios } = await mountDataTable({
        props: {
          items,
          headers: Array.from({ length: 6 }, (_, i) => ({ key: 'c' + i, title: 'Field ' + i })),
          dataMode: 'client',
          pageSize: 25,
          showPagination: true,
          selectable: true,
          selectedItems: [items[1]]
        }
      });
      expect(wrapper.findAll('tbody tr')).toHaveLength(25);
      expect(wrapper.find('.mobile-card-list').exists()).toBe(false);
      expect(wrapper.findAll('*').length).toBeLessThan(1400);
      await resize(959);
      expect(wrapper.find('table').exists()).toBe(false);
      expect(wrapper.findAll('.mobile-data-card')).toHaveLength(25);
      await wrapper.setProps({ mobileCardView: false });
      expect(wrapper.findAll('tbody tr')).toHaveLength(25);
      await wrapper.setProps({ mobileCardView: true });
      await resize(960);
      expect(wrapper.findAll('tbody tr')).toHaveLength(25);
      expect((wrapper.vm as unknown as { getSelectedItems(): unknown[] }).getSelectedItems()).toEqual([items[1]]);
      expect(axios.get).not.toHaveBeenCalled();
      wrapper.unmount();
    } finally {
      await resize(initial);
    }
  });

  it('bounds key lookups and drops missing selections on replacement', async () => {
    const items = Array.from({ length: 1000 }, (_, id) => ({ id }));
    const uniqueKey = vi.fn((row: { id: number }) => row.id);
    const { wrapper } = await mountDataTable({
      props: {
        items,
        uniqueKey,
        dataMode: 'client',
        showPagination: true,
        pageSize: 10,
        selectable: true,
        multiSelect: true,
        bulkMode: true,
        selectedItems: items.slice(-25)
      }
    });
    const vm = wrapper.vm as unknown as { getSelectedItems(): unknown[] };
    expect(vm.getSelectedItems()).toHaveLength(25);
    expect(uniqueKey.mock.calls.length).toBeLessThan(items.length * 5);
    uniqueKey.mockClear();
    await wrapper.setProps({ items: items.slice(0, -1) });
    await flushTable();
    expect(vm.getSelectedItems()).toEqual(items.slice(-25, -1));
    expect(uniqueKey.mock.calls.length).toBeLessThan(items.length * 5);
    wrapper.unmount();
  });

  it('observes nested grouping keys without traversing unrelated cells', async () => {
    const read = vi.fn(() => 42);
    const items = ref([
      {
        id: 1,
        category: { name: 'A' },
        get payload() {
          return read();
        }
      }
    ]);
    useTableSelection(items);
    const { groupedItems } = useTableSelection(items, { groupBy: 'category.name' });
    expect(groupedItems.value[0].groupKey).toBe('A');
    items.value[0].category.name = 'B';
    await nextTick();
    expect(groupedItems.value[0].groupKey).toBe('B');
    expect(read).not.toHaveBeenCalled();
  });

  it('shares unchanged rows and keeps the original date for custom actions', async () => {
    const raw = { id: 1, createdAt: '2024-03-20' };
    const other = { id: 2, createdAt: '' };
    const axios = createAxiosMock(createPaginatedResponse([raw, other]));
    const Seen = markRaw(defineComponent({ props: ['item'], template: '<div data-original>{{ item.createdAt }}</div>' }));
    const { wrapper } = await mountDataTable({
      axios,
      props: {
        autoFetch: true,
        headers: [{ title: 'Date', key: 'createdAt', type: 'date', dateMode: 'range' }],
        customActions: [{ title: 'Inspect', component: Seen }]
      }
    });
    await flushTable();
    const rows = (wrapper.vm as unknown as { getItems(): (typeof raw)[] }).getItems();
    expect(toRaw(rows[1])).toBe(other);
    expect(rows[0].createdAt).not.toBe(raw.createdAt);
    expect(raw.createdAt).toBe('2024-03-20');
    await findActionButton(wrapper, 'Inspect')!.trigger('click');
    await flushTable();
    expect(document.querySelector('[data-original]')?.textContent).toBe(raw.createdAt);
    wrapper.unmount();
  });
});
