import { describe, expect, it, vi } from 'vitest';
import { createAxiosMock, createPaginatedResponse, flushTable, mountDataTable } from './harness';

describe('table request recovery', () => {
  it('keeps the displayed range and page on failure, then retries the requested page', async () => {
    const axios = createAxiosMock(createPaginatedResponse([{ id: 1, name: 'First' }], 0, 1, 2));
    const { wrapper } = await mountDataTable({ axios, props: { autoFetch: true, pageSize: 1, dataMode: 'server' } });
    await flushTable();
    const pages = wrapper.getComponent({ name: 'VPagination' });
    axios.get.mockRejectedValueOnce({ request: {} });
    pages.vm.$emit('update:modelValue', 2);
    await vi.waitFor(() => expect(wrapper.find('.data-table-error button').exists()).toBe(true));
    await flushTable();
    expect(pages.props('modelValue')).toBe(1);
    expect(wrapper.get('.atlas-count').text()).toContain('1–1 / 2');
    expect(wrapper.vm.getItems()).toEqual([{ id: 1, name: 'First' }]);
    axios.get.mockResolvedValueOnce(createPaginatedResponse([{ id: 2, name: 'Second' }], 1, 1, 2));
    await wrapper.get('.data-table-error button').trigger('click');
    await flushTable();
    expect(axios.get.mock.lastCall?.[1].params).toEqual({ page: 1, size: 1 });
    expect(pages.props('modelValue')).toBe(2);
    expect(wrapper.get('.atlas-count').text()).toContain('2–2 / 2');
    expect(wrapper.vm.getItems()).toEqual([{ id: 2, name: 'Second' }]);
  });

  it('offers retry without displaying an empty table and shows rows after recovery', async () => {
    const axios = createAxiosMock();
    axios.get.mockRejectedValueOnce({ request: {} });
    const { wrapper } = await mountDataTable({ axios, props: { autoFetch: true } });
    await flushTable();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.find('thead').exists()).toBe(true);
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);
    expect(wrapper.get('tbody .atlas-read-error td').attributes('colspan')).toBe(String(wrapper.findAll('thead th').length));
    axios.get.mockResolvedValueOnce({ data: { content: [{ id: 1, name: 'Recovered' }], page: { totalElements: 1, totalPages: 1 } } });
    await wrapper.find('.data-table-error button').trigger('click');
    await flushTable();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Recovered');
  });
  it('preserves previously loaded rows and selection after a failed refresh', async () => {
    const axios = createAxiosMock();
    const { wrapper } = await mountDataTable({
      axios,
      props: { selectable: true, selectedItems: [{ id: 1, name: 'Existing' }], items: [{ id: 1, name: 'Existing' }] }
    });
    axios.get.mockRejectedValueOnce({ request: {} });
    await wrapper.vm.fetchData();
    await flushTable();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Existing');
    expect(wrapper.vm.getItems()).toEqual([{ id: 1, name: 'Existing' }]);
    expect(wrapper.emitted('read-error')).toHaveLength(1);
    expect(wrapper.emitted('selection-change')).toBeUndefined();
    expect(wrapper.find('.pagination-wrapper').exists()).toBe(true);
  });
  it('renders all rows when pagination is disabled', async () => {
    const items = Array.from({ length: 15 }, (_, id) => ({ id, name: `Item ${id}` }));
    const { wrapper } = await mountDataTable({ props: { items, showPagination: false } });
    expect(wrapper.findAll('tbody tr')).toHaveLength(15);
  });
});

it.each(['desktop', 'grouped', 'mobile'])('shows one plain-text server message for %s and retries only the read', async (mode) => {
  const axios = createAxiosMock();
  const data = { message: '<b>try again</b>' };
  axios.get.mockRejectedValueOnce({ response: { data, status: 400 } });
  const readMessage = vi.fn(() => data.message);
  const old = window.innerWidth;
  if (mode === 'mobile') Object.defineProperty(window, 'innerWidth', { value: 450, configurable: true });
  const { wrapper } = await mountDataTable({
    axios,
    readMessage,
    props: { autoFetch: true, ...(mode === 'grouped' ? { groupBy: 'name' } : {}) }
  });
  try {
    await flushTable();
    expect(readMessage).toHaveBeenCalledWith(data);
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1);
    const alert = wrapper.get('.data-table-error');
    expect(alert.get('p').text()).toBe(data.message);
    expect(alert.find('b').exists()).toBe(false);
    if (mode === 'mobile') expect(wrapper.find('.mobile-card-list [role="alert"]').exists()).toBe(true);
    expect(wrapper.find('.mobile-data-card__empty').exists()).toBe(false);
    await alert.get('button').trigger('click');
    await flushTable();
    expect(axios.get).toHaveBeenCalledTimes(2);
    expect(axios.post).not.toHaveBeenCalled();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  } finally {
    wrapper.unmount();
    Object.defineProperty(window, 'innerWidth', { value: old, configurable: true, writable: true });
  }
});
it('does not expose raw server data when the host mapper throws', async () => {
  const axios = createAxiosMock();
  axios.get.mockRejectedValueOnce({ response: { status: 500, data: { message: 'private-data' } } });
  const { wrapper } = await mountDataTable({
    axios,
    readMessage: () => {
      throw new Error('private-error');
    },
    props: { autoFetch: true }
  });
  await flushTable();
  expect(wrapper.get('[role="alert"] p').text()).toBeTruthy();
  expect(wrapper.text()).not.toMatch(/500|private/);
  wrapper.unmount();
});
