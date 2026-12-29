import { defineComponent, markRaw } from 'vue';
import { it, expect, vi } from 'vitest';
import { createAxiosMock, createPaginatedResponse, findActionButton, flushTable, mountDataTable } from './harness';

const items = Array.from({ length: 12 }, (_, id) => ({ id, name: 'Name ' + id }));

it.each([undefined, 'client'])('paginates an offline list with default height in mode %s', async (dataMode) => {
  const { wrapper, axios } = await mountDataTable({ props: { items, dataMode, apiResource: undefined, height: undefined } });
  expect(wrapper.props('height')).toBe(480);
  expect(wrapper.findAll('tbody tr')).toHaveLength(10);
  wrapper.getComponent({ name: 'VPagination' }).vm.$emit('update:modelValue', 2);
  await flushTable();
  expect(wrapper.findAll('tbody tr')).toHaveLength(2);
  expect(wrapper.get('tbody').text()).toContain('Name 11');
  expect(axios.get).not.toHaveBeenCalled();
  wrapper.unmount();
});

it.each([{ dataMode: 'server' }, { dataMode: 'client', autoFetch: true }])(
  'fails locally for remote reads without a resource %j',
  async (props) => {
    const { wrapper, axios } = await mountDataTable({ props: { autoFetch: undefined, ...props, apiResource: '  ' } });
    await flushTable();
    expect(wrapper.find('.data-table-error').exists()).toBe(true);
    await wrapper.get('.data-table-error .ui-state__button').trigger('click');
    expect(axios.get).not.toHaveBeenCalled();
    wrapper.unmount();
  }
);

it('does not send an implicit POST without an endpoint', async () => {
  const { wrapper, axios } = await mountDataTable({ props: { apiResource: undefined, items, actions: ['create'] } });
  await findActionButton(wrapper, 'ایجاد')!.trigger('click');
  await flushTable();
  const save = [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'ایجاد');
  expect(save).toBeDefined();
  save!.click();
  await flushTable();
  expect(axios.post).not.toHaveBeenCalled();
  expect(wrapper.find('.data-table-error').exists()).toBe(true);
  wrapper.unmount();
});

it('supports a local submit handler without a follow-up network request', async () => {
  const submitHandler = vi.fn().mockResolvedValue(true);
  const form = markRaw(defineComponent({ emits: ['submit'], template: '<span />' }));
  const { wrapper, axios } = await mountDataTable({
    props: { apiResource: undefined, dataMode: 'client', items, submitHandler, formComponent: form, actions: ['create'] }
  });
  await findActionButton(wrapper, 'ایجاد')!.trigger('click');
  await flushTable();
  wrapper.getComponent(form).vm.$emit('submit', { name: 'Next' });
  await flushTable();
  expect(submitHandler).toHaveBeenCalledTimes(1);
  expect(axios.get).not.toHaveBeenCalled();
  expect(wrapper.find('.data-table-error').exists()).toBe(false);
  wrapper.unmount();
});

it('isolates app clients and gives explicit table overrides precedence', async () => {
  const a = createAxiosMock(createPaginatedResponse([{ id: 1, name: 'First' }]));
  const b = createAxiosMock(createPaginatedResponse([{ id: 2, name: 'Second' }]));
  const props = { autoFetch: true, dataMode: 'server', axiosInstance: undefined };
  const first = await mountDataTable({ props, appClient: a });
  const second = await mountDataTable({ props, appClient: b });
  const override = await mountDataTable({ props: { ...props, axiosInstance: b }, appClient: a });
  await flushTable();
  expect(first.wrapper.get('tbody').text()).toContain('First');
  expect(second.wrapper.get('tbody').text()).toContain('Second');
  expect(override.wrapper.get('tbody').text()).toContain('Second');
  expect(a.get).toHaveBeenCalledTimes(1);
  expect(b.get).toHaveBeenCalledTimes(2);
  for (const instance of [first, second, override]) instance.wrapper.unmount();
});

it.each(['//other.invalid/path', 'https://other.invalid/path'])('does not forward the injected transport to %s', async (apiResource) => {
  const client = createAxiosMock();
  const { wrapper } = await mountDataTable({ props: { apiResource, autoFetch: true, axiosInstance: undefined }, appClient: client });
  await flushTable();
  expect(client.get).not.toHaveBeenCalled();
  expect(wrapper.find('.data-table-error').exists()).toBe(true);
  wrapper.unmount();
});
