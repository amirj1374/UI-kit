import type CustomDataTableV2 from '@/components/shared/data-table-v2/CustomDataTableV2.vue';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { createAxiosMock, createPaginatedResponse, findActionButton, flushTable, mountDataTable } from './harness';

const rows = [
  { id: 1, name: 'Charlie' },
  { id: 2, name: 'Bravo' },
  { id: 3, name: 'Alpha' }
];
const headers = [{ title: 'Name', key: 'name', sortable: true, sortKey: 'person.fullName' }];
const names = (w: VueWrapper) => w.findAll('tbody tr').map((row) => row.text().trim());
const sort = (w: VueWrapper) =>
  w
    .findAll('thead th')
    .find((th) => th.text().includes('Name'))!
    .trigger('click');
const page = (w: VueWrapper, n: number) => w.getComponent({ name: 'VPagination' }).vm.$emit('update:modelValue', n);
const table = (w: VueWrapper) =>
  w.vm as unknown as {
    fetchData(): Promise<void>;
    getItems(): typeof rows;
    getSelectedItems(): unknown[];
    setCriteria: InstanceType<typeof CustomDataTableV2>['setCriteria'];
  };
afterEach(() => vi.useRealTimers());

describe('explicit processing modes', () => {
  it('sorts the entire client array before slicing, resets the page and never fetches', async () => {
    vi.useFakeTimers();
    const { wrapper, axios } = await mountDataTable({
      props: { dataMode: 'client', items: rows, headers, pageSize: 2, autoFetch: undefined }
    });
    expect(names(wrapper)).toEqual(['Charlie', 'Bravo']);
    page(wrapper, 2);
    await flushTable();
    expect(names(wrapper)).toEqual(['Alpha']);
    await sort(wrapper);
    await flushTable();
    expect(names(wrapper)).toEqual(['Alpha', 'Bravo']);
    await sort(wrapper);
    await flushTable();
    expect(names(wrapper)).toEqual(['Charlie', 'Bravo']);
    await sort(wrapper);
    await flushTable();
    expect(names(wrapper)).toEqual(['Charlie', 'Bravo']);
    await wrapper.setProps({ pageSize: 1 });
    expect(names(wrapper)).toEqual(['Charlie']);
    page(wrapper, 3);
    await flushTable();
    expect(names(wrapper)).toEqual(['Alpha']);
    await wrapper.setProps({ items: rows.slice(0, 1) });
    expect(names(wrapper)).toEqual(['Charlie']);
    await vi.advanceTimersByTimeAsync(500);
    expect(axios.get).not.toHaveBeenCalled();
    expect(rows[0].name).toBe('Charlie');
    wrapper.unmount();
  });
  it('handles nested numeric keys, missing values and unpaged local lists', async () => {
    const items = [{ id: 1, meta: { n: 12 } }, { id: 2 }, { id: 3, meta: { n: 2 } }];
    const { wrapper, axios } = await mountDataTable({
      props: { dataMode: 'client', items, headers: [{ title: 'Name', key: 'meta.n', sortable: true }], pageSize: 1, showPagination: false }
    });
    await sort(wrapper);
    await flushTable();
    expect(names(wrapper)).toEqual(['2', '12', '']);
    expect(axios.get).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it('sends mapped server sort, resets page, preserves order and removes cleared sort', async () => {
    vi.useFakeTimers();
    const axios = createAxiosMock(createPaginatedResponse(rows.slice(0, 2), 0, 2, 4, 2));
    const { wrapper } = await mountDataTable({
      axios,
      props: { dataMode: 'server', headers, autoFetch: true, pageSize: 2, queryParams: { q: 1 } }
    });
    await flushTable();
    page(wrapper, 2);
    await vi.advanceTimersByTimeAsync(310);
    expect(axios.get.mock.lastCall?.[1].params.page).toBe(1);
    for (const direction of ['asc', 'desc', null]) {
      await sort(wrapper);
      await vi.advanceTimersByTimeAsync(310);
      expect(axios.get.mock.lastCall?.[1].params).toEqual({
        q: 1,
        page: 0,
        size: 2,
        ...(direction ? { sort: 'person.fullName,' + direction } : {})
      });
      expect(names(wrapper)).toEqual(['Charlie', 'Bravo']);
    }
    expect(axios.get).toHaveBeenCalledTimes(5);
    wrapper.unmount();
  });
  it('shows all server rows for an appended or oversized page', async () => {
    const axios = createAxiosMock(createPaginatedResponse(rows));
    const { wrapper } = await mountDataTable({
      axios,
      props: { dataMode: 'server', headers, pageSize: 1, autoFetch: true, enableInfiniteScroll: true }
    });
    await flushTable();
    expect(names(wrapper)).toEqual(['Charlie', 'Bravo', 'Alpha']);
    wrapper.unmount();
  });
});

describe('source changes', () => {
  it('aborts the old read and ignores its late result after switching URL and client together', async () => {
    const axios = createAxiosMock();
    let finish!: () => void;
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve(createPaginatedResponse(rows));
      })
    );
    const { wrapper } = await mountDataTable({ axios, props: { autoFetch: true, headers } });
    const next = createAxiosMock(createPaginatedResponse([{ id: 4, name: 'New' }]));
    await wrapper.setProps({ axiosInstance: next, apiResource: '/new' });
    await flushPromises();
    expect(axios.get.mock.calls[0][1].signal.aborted).toBe(true);
    expect(next.get).toHaveBeenCalledTimes(1);
    expect(next.get.mock.calls[0][0]).toBe('/new');
    finish();
    await flushPromises();
    expect(names(wrapper)).toEqual(['New']);
    wrapper.unmount();
  });
  it('clears stale selection, query state, sort, dialogs and pending timers without autoFetch', async () => {
    vi.useFakeTimers();
    const { wrapper, axios } = await mountDataTable({
      props: { items: rows, headers, actions: ['delete'], selectedItems: [rows[0]], selectable: true }
    });
    table(wrapper).setCriteria({ old: 'criteria' });
    await findActionButton(wrapper, 'حذف')!.trigger('click');
    await flushTable();
    await wrapper.setProps({ pageSize: 5 });
    await wrapper.setProps({ apiResource: '/other' });
    await vi.advanceTimersByTimeAsync(500);
    expect(table(wrapper).getItems()).toEqual([]);
    expect(table(wrapper).getSelectedItems()).toEqual([]);
    expect(wrapper.emitted('selection-change')?.at(-1)).toEqual([[]]);
    expect(axios.get).not.toHaveBeenCalled();
    expect(axios.delete).not.toHaveBeenCalled();
    await table(wrapper).fetchData();
    expect(axios.get.mock.lastCall?.[0]).toBe('/other');
    expect(axios.get.mock.lastCall?.[1].params).toEqual({ page: 0, size: 5 });
    wrapper.unmount();
  });
  it('changes just the client, keeps the URL and respects manual loading', async () => {
    const { wrapper, axios } = await mountDataTable({ props: { items: rows } });
    const next = createAxiosMock(createPaginatedResponse([rows[2]]));
    await wrapper.setProps({ axiosInstance: next });
    await flushPromises();
    expect(next.get).not.toHaveBeenCalled();
    await table(wrapper).fetchData();
    expect(axios.get).not.toHaveBeenCalled();
    expect(next.get.mock.lastCall?.[0]).toBe('/api/items');
    expect(table(wrapper).getItems()).toEqual([rows[2]]);
    wrapper.unmount();
  });
  it.each([true, false])('isolates late delete result (%s) even after switching back', async (success) => {
    const { wrapper, axios } = await mountDataTable({ props: { items: rows, actions: ['delete'] } });
    let finish!: () => void;
    axios.delete.mockReturnValueOnce(
      new Promise((resolve, reject) => {
        finish = () => (success ? resolve({}) : reject(new Error('old resource')));
      })
    );
    await findActionButton(wrapper, 'حذف')!.trigger('click');
    await flushTable();
    [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'حذف')!.click();
    await flushTable();
    expect(axios.delete).toHaveBeenCalledTimes(1);
    await wrapper.setProps({ apiResource: '/other' });
    await wrapper.setProps({ apiResource: '/api/items', items: [{ id: 1, name: 'Fresh' }] });
    finish();
    await flushPromises();
    expect(table(wrapper).getItems()).toEqual([{ id: 1, name: 'Fresh' }]);
    expect(axios.get).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

describe('coordination of modes and source', () => {
  it('starts fresh at page one with no previous sort and one automatic read', async () => {
    vi.useFakeTimers();
    const axios = createAxiosMock(createPaginatedResponse(rows, 0, 3, 6, 2));
    const { wrapper } = await mountDataTable({ axios, props: { headers, dataMode: 'server', autoFetch: true, pageSize: 3 } });
    await flushTable();
    await sort(wrapper);
    await vi.advanceTimersByTimeAsync(310);
    page(wrapper, 2);
    await vi.advanceTimersByTimeAsync(310);
    expect(axios.get.mock.lastCall?.[1].params).toEqual({ sort: 'person.fullName,asc', page: 1, size: 3 });
    axios.get.mockClear();
    await wrapper.setProps({ apiResource: '/another' });
    await vi.advanceTimersByTimeAsync(650);
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get.mock.lastCall?.[1].params).toEqual({ page: 0, size: 3 });
    wrapper.unmount();
  });
  it('keeps grouped rows on the local page and accepts replacement rows on mode changes', async () => {
    const { wrapper, axios } = await mountDataTable({ props: { items: rows, headers, dataMode: 'client', groupBy: 'name', pageSize: 2 } });
    const groups = () => (wrapper.vm as unknown as { groupedItems: { groupKey: string }[] }).groupedItems.map((g) => g.groupKey);
    expect(groups()).toEqual(['Bravo', 'Charlie']);
    page(wrapper, 2);
    await flushTable();
    expect(groups()).toEqual(['Alpha']);
    await wrapper.setProps({ dataMode: 'server', items: [{ id: 4, name: 'Delta' }] });
    await flushTable();
    expect(groups()).toEqual(['Delta']);
    expect(axios.get).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it('does not reslice the accumulated server list after scroll', async () => {
    const axios = createAxiosMock();
    axios.get
      .mockResolvedValueOnce(createPaginatedResponse([rows[0]], 0, 1, 2, 2))
      .mockResolvedValueOnce(createPaginatedResponse([rows[1]], 1, 1, 2, 2));
    const { wrapper } = await mountDataTable({
      axios,
      props: { headers, dataMode: 'server', autoFetch: true, enableInfiniteScroll: true, pageSize: 1 }
    });
    await flushTable();
    const container = wrapper.get('.data-table-container');
    Object.defineProperties(container.element, {
      scrollTop: { configurable: true, value: 950 },
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 100 }
    });
    await container.trigger('scroll');
    await flushTable();
    expect(names(wrapper)).toEqual(['Charlie', 'Bravo']);
    wrapper.unmount();
  });
  it('loads one full dataset when explicitly requested in client mode', async () => {
    const axios = createAxiosMock(createPaginatedResponse(rows));
    const { wrapper } = await mountDataTable({ axios, props: { headers, dataMode: 'client', autoFetch: true, pageSize: 1 } });
    await flushTable();
    expect(axios.get.mock.lastCall?.[1].params).toEqual({});
    expect(names(wrapper)).toEqual(['Charlie']);
    page(wrapper, 3);
    await flushTable();
    expect(names(wrapper)).toEqual(['Alpha']);
    expect(axios.get).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });
});

it.each([
  ['create', 'ایجاد', 'ایجاد', 'post'],
  ['edit', 'ویرایش', 'ذخیره', 'put'],
  ['bulk', 'حذف گروهی', 'حذف 1 آیتم', 'delete']
] as const)('never applies a late %s to a new client or refreshes it', async (action, open, confirm, method) => {
  const { wrapper, axios } = await mountDataTable({
    props:
      action === 'bulk'
        ? { items: rows, selectable: true, multiSelect: true, enableGroupDelete: true, selectedItems: [rows[0]] }
        : { items: rows, actions: [action] }
  });
  let finish!: () => void;
  axios[method].mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve({ data: { id: 99, name: 'Old' } });
    })
  );
  await findActionButton(wrapper, open)!.trigger('click');
  await flushTable();
  [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === confirm)!.click();
  await flushTable();
  expect(axios[method]).toHaveBeenCalledTimes(1);
  const next = createAxiosMock();
  await wrapper.setProps({ axiosInstance: next, items: [{ id: 7, name: 'Fresh' }] });
  await flushPromises();
  finish();
  await flushPromises();
  expect(table(wrapper).getItems()).toEqual([{ id: 7, name: 'Fresh' }]);
  expect(next.get).not.toHaveBeenCalled();
  expect(next[method]).not.toHaveBeenCalled();
  expect(axios.get).not.toHaveBeenCalled();
  wrapper.unmount();
});
