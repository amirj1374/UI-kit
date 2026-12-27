import { describe, expect, it } from 'vitest';
import { createAxiosMock, flushTable, mountDataTable } from './harness';

describe('table request recovery', () => {
  it('offers retry without displaying an empty table and shows rows after recovery', async () => {
    const axios = createAxiosMock();
    axios.get.mockRejectedValueOnce({ request: {} });
    const { wrapper } = await mountDataTable({ axios, props: { autoFetch: true } });
    await flushTable();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.find('tbody').exists()).toBe(false);
    axios.get.mockResolvedValueOnce({ data: { content: [{ id: 1, name: 'Recovered' }], page: { totalElements: 1, totalPages: 1 } } });
    await wrapper.find('.data-table-error button').trigger('click');
    await flushTable();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Recovered');
  });
  it('keeps previously loaded rows visible after a failed refresh', async () => {
    const axios = createAxiosMock();
    const { wrapper } = await mountDataTable({ axios, props: { items: [{ id: 1, name: 'Existing' }] } });
    axios.get.mockRejectedValueOnce({ request: {} });
    await (wrapper.vm as any).fetchData();
    await flushTable();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Existing');
  });
  it('renders all rows when pagination is disabled', async () => {
    const items = Array.from({ length: 15 }, (_, id) => ({ id, name: `Item ${id}` }));
    const { wrapper } = await mountDataTable({ props: { items, showPagination: false } });
    expect(wrapper.findAll('tbody tr')).toHaveLength(15);
  });
});
