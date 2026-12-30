import { expect, it, vi } from 'vitest';
import { createAxiosMock, createPaginatedResponse, flushTable, mountDataTable } from './harness';

const row = (id: number) => ({ id, name: 'Row ' + id });
const result = (id: number, total = 2) => createPaginatedResponse(id ? [row(id)] : [], Math.max(0, id - 1), 1, total);
async function setup() {
  const axios = createAxiosMock(result(1));
  const { wrapper } = await mountDataTable({
    axios,
    props: { autoFetch: true, pageSize: 1, dataMode: 'server', queryParams: { tenant: 'a' } }
  });
  await flushTable();
  const pages = wrapper.getComponent({ name: 'VPagination' });
  const vm = wrapper.vm;
  const params = () => axios.get.mock.lastCall?.[1].params;
  async function second() {
    axios.get.mockResolvedValueOnce(result(2));
    pages.vm.$emit('update:modelValue', 2);
    await vi.waitFor(() => expect(vm.getItems()[0]?.id).toBe(2));
  }
  return { axios, wrapper, vm, params, second, pages };
}

it('replays the failed query including mutable per-call inputs and discards it after success', async () => {
  const { axios, vm, params, wrapper } = await setup();
  const criteria = { tags: ['A'], nested: { n: 2 } };
  axios.get.mockRejectedValueOnce({ request: {} }).mockRejectedValueOnce({ request: {} });
  await vm.fetchData(criteria);
  criteria.tags.push('B');
  criteria.nested.n = 5;
  await wrapper.get('.data-table-error button').trigger('click');
  await flushTable();
  expect(params()).toEqual({ tenant: 'a', page: 0, size: 1, tags: ['A'], nested: { n: 2 } });
  await vm.retry();
  expect(params()).toEqual({ tenant: 'a', page: 0, size: 1, tags: ['A'], nested: { n: 2 } });
  await vm.refresh();
  expect(params()).toEqual({ tenant: 'a', page: 0, size: 1 });
});
it('searches and resets only once, refreshes the selected page and keeps fixed parameters', async () => {
  const { vm, params, axios, second, wrapper } = await setup();
  await second();
  await vm.search({ 'name.equals': 'One' });
  expect(params()).toEqual({ tenant: 'a', 'name.equals': 'One', page: 0, size: 1 });
  await second();
  axios.get.mockResolvedValueOnce(result(2));
  await vm.refresh();
  expect(params()).toEqual({ tenant: 'a', 'name.equals': 'One', page: 1, size: 1 });
  await vm.resetSearch();
  await new Promise((resolve) => setTimeout(resolve, 380));
  expect(params()).toEqual({ tenant: 'a', page: 0, size: 1 });
  expect(axios.get).toHaveBeenCalledTimes(6);
  expect(wrapper.emitted('read-start')).toHaveLength(6);
});
it('recovers once from a removed last page and publishes only the corrected rows', async () => {
  const { vm, axios, second, wrapper, params, pages } = await setup();
  await second();
  axios.get.mockResolvedValueOnce(result(0, 1)).mockResolvedValueOnce(result(1, 1));
  await vm.refresh();
  await flushTable();
  expect(params()).toEqual({ tenant: 'a', page: 0, size: 1 });
  expect(axios.get).toHaveBeenCalledTimes(4);
  expect(wrapper.emitted('page-loaded')).toHaveLength(3);
  expect(vm.getItems()).toEqual([row(1)]);
  expect(wrapper.get('.atlas-count').text()).toContain('1–1 / 1');
  expect(pages.props('modelValue')).toBe(1);
});
it('retains the old page after a failed corrective request and retries the corrected cursor', async () => {
  const { vm, axios, second, wrapper, params } = await setup();
  await second();
  axios.get.mockResolvedValueOnce(result(0, 1)).mockRejectedValueOnce({ request: {} });
  await vm.fetchData({ category: 'One' });
  expect(wrapper.get('.atlas-count').text()).toContain('2–2 / 2');
  expect(vm.getItems()).toEqual([row(2)]);
  axios.get.mockResolvedValueOnce(result(1, 1));
  await vm.retry();
  await flushTable();
  expect(params()).toEqual({ tenant: 'a', category: 'One', page: 0, size: 1 });
  expect(wrapper.get('.atlas-count').text()).toContain('1–1 / 1');
});
it('returns to page one without a second request when no rows remain', async () => {
  const { vm, axios, second, wrapper, params } = await setup();
  await second();
  axios.get.mockResolvedValueOnce(result(0, 0));
  await vm.refresh();
  await flushTable();
  expect(axios.get).toHaveBeenCalledTimes(3);
  expect(wrapper.get('.atlas-count').text()).toContain('0–0 / 0');
  await vm.refresh();
  expect(params().page).toBe(0);
});
it('does not send failed request parameters to a different resource', async () => {
  const { vm, axios, wrapper, params } = await setup();
  axios.get.mockRejectedValueOnce({ request: {} });
  await vm.fetchData({ category: 'old' });
  await wrapper.setProps({ apiResource: '/another' });
  await flushTable();
  expect(params()).toEqual({ tenant: 'a', page: 0, size: 1 });
});
it('bounds recovery when another page disappears during the follow-up', async () => {
  const { vm, axios, wrapper, pages } = await setup();
  axios.get.mockResolvedValueOnce(result(1, 4));
  await vm.refresh();
  axios.get.mockResolvedValueOnce(result(0, 3)).mockResolvedValueOnce(result(0, 2));
  pages.vm.$emit('update:modelValue', 4);
  await vi.waitFor(() => expect(wrapper.find('.data-table-error').exists()).toBe(true));
  expect(axios.get).toHaveBeenCalledTimes(4);
  expect(vm.getItems()).toEqual([row(1)]);
  expect(wrapper.get('.atlas-count').text()).toContain('1–1 / 4');
});
