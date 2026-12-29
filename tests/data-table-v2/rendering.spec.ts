import { describe, expect, it } from 'vitest';
import { reactive } from 'vue';
import { createTableHeaders, flushTable, mountDataTable } from './harness';

describe('CustomDataTableV2 rendering', () => {
  it('reserves an actions column for row controls only and keeps toolbar labels accessible', async () => {
    const { wrapper } = await mountDataTable({
      props: { items: [{ id: 1, name: 'A' }], actions: ['create', 'filter', 'manual'], showRefreshButton: true }
    });
    try {
      const toolbar = wrapper.findAll('.atlas-toolbar button');
      expect(toolbar).toHaveLength(4);
      expect(toolbar.every((btn) => btn.text().trim() && btn.find('svg[aria-hidden="true"]').exists())).toBe(true);
      expect(wrapper.findAll('thead th')).toHaveLength(2);
      await wrapper.setProps({ actions: ['edit', 'delete', 'view'] });
      expect(wrapper.findAll('thead th')).toHaveLength(3);
      expect(wrapper.findAll('.atlas-action-cell button')).toHaveLength(3);
      await wrapper.setProps({ actions: [], customButtons: [{ label: 'Details', onClick: () => undefined }] });
      expect(wrapper.get('.atlas-action-cell').text()).toContain('Details');
    } finally {
      wrapper.unmount();
    }
  });
  it('shows the active page and updates the range on client navigation', async () => {
    const { wrapper, axios } = await mountDataTable({
      props: {
        dataMode: 'client',
        items: [
          { id: 1, name: 'A' },
          { id: 2, name: 'B' },
          { id: 3, name: 'C' }
        ],
        pageSize: 2,
        showPagination: true
      }
    });
    try {
      expect(wrapper.get('.atlas-count').text()).toContain('1–2 / 3');
      await wrapper.findAll('.atlas-pages .v-pagination__item button')[1].trigger('click');
      await flushTable();
      expect(wrapper.get('.atlas-pages [aria-current="true"]').text()).toBe('2');
      expect(wrapper.get('.atlas-count').text()).toContain('3–3 / 3');
      expect(wrapper.get('tbody').text()).toContain('C');
      expect(axios.get).not.toHaveBeenCalled();
    } finally {
      wrapper.unmount();
    }
  });
  it('mounts with the minimum public contract and renders headers', async () => {
    const { wrapper } = await mountDataTable();
    expect(wrapper.find('.data-table-container').exists()).toBe(true);
    expect(wrapper.text()).toContain('Name');
    expect(wrapper.text()).toContain('Status');
  });

  it('reacts to in-place row additions and row field edits on the items array', async () => {
    const items = reactive([{ code: 'a-1', name: 'Alpha', status: 'ACTIVE' }]);
    const { wrapper } = await mountDataTable({ props: { items, uniqueKey: 'code' } });
    expect(wrapper.text()).toContain('Alpha');

    items.push({ code: 'b-2', name: 'Beta', status: 'ACTIVE' });
    await flushTable();
    expect(wrapper.text()).toContain('Beta');

    items[0].name = 'Alpha (edited)';
    await flushTable();
    expect(wrapper.text()).toContain('Alpha (edited)');
  });

  it('renders local rows and reacts when the items prop is replaced', async () => {
    const { wrapper } = await mountDataTable({
      props: { items: [{ code: 'a-1', name: 'Alpha', status: 'ACTIVE' }], uniqueKey: 'code' }
    });
    expect(wrapper.text()).toContain('Alpha');
    await wrapper.setProps({ items: [{ code: 'b-2', name: 'Beta', status: 'INACTIVE' }] });
    await flushTable();
    expect(wrapper.text()).toContain('Beta');
    expect(wrapper.text()).not.toContain('Alpha');
  });

  it('uses formatter, renderer, conditional style, and configured headers', async () => {
    const headers = createTableHeaders();
    headers[0].formatter = (value) => `formatted:${value}`;
    headers[1].customRenderer = (item) => `rendered:${item.status}`;
    headers[1].conditionalStyle = () => ({ color: 'rgb(255, 0, 0)' });
    const { wrapper } = await mountDataTable({ props: { headers, items: [{ id: 1, name: 'Alpha', status: 'ACTIVE' }] } });
    expect(wrapper.text()).toContain('formatted:Alpha');
    expect(wrapper.text()).toContain('rendered:ACTIVE');
    expect(wrapper.html()).toContain('color: rgb(255, 0, 0)');
  });

  it('shows the existing no-data message for empty local data', async () => {
    const { wrapper } = await mountDataTable();
    expect(wrapper.text()).toContain('رکوردی یافت نشد');
  });

  it('uses expandable cards on small screens while preserving the table API', async () => {
    const previousWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 500 });
    window.dispatchEvent(new Event('resize'));

    const headers = [
      { title: 'Name', key: 'name', mobilePriority: 1 },
      { title: 'Status', key: 'status', mobilePriority: 2 },
      { title: 'Description', key: 'description' }
    ];
    const { wrapper } = await mountDataTable({
      props: { headers, items: [{ id: 1, name: 'Alpha', status: 'ACTIVE', description: 'Full details' }], mobileCardFieldCount: 2 }
    });
    await flushTable();

    expect(wrapper.find('.mobile-card-list').exists()).toBe(true);
    expect(wrapper.find('.mobile-data-card__details').exists()).toBe(false);
    const detailsButton = wrapper.find('.mobile-data-card__details-button');
    await detailsButton.trigger('click');
    await flushTable();
    expect(wrapper.find('.mobile-data-card__details').text()).toContain('Full details');

    wrapper.unmount();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: previousWidth });
    window.dispatchEvent(new Event('resize'));
  });
});
