import type { TableResponseMapper } from '@/types/componentTypes/DataTableTypes';
import { defineComponent, markRaw } from 'vue';
import { expect, it, vi } from 'vitest';
import { createAxiosMock, createPaginatedResponse, findActionButton, flushTable, mountDataTable } from './harness';

const Form = markRaw(
  defineComponent({
    props: ['loading', 'formError', 'fieldErrors', 'label'],
    emits: ['submit'],
    template: '<button data-submit @click="$emit(\'submit\', {name:label})">{{formError}}</button>'
  })
);
async function open(submitHandler: ReturnType<typeof vi.fn>, extra: Record<string, unknown> = {}) {
  const mounted = await mountDataTable({
    props: { actions: ['create'], formComponent: Form, formProps: { label: 'test' }, submitHandler, ...extra }
  });
  await findActionButton(mounted.wrapper, 'ایجاد')!.trigger('click');
  await flushTable();
  return { ...mounted, form: mounted.wrapper.getComponent(Form), dialog: mounted.wrapper.getComponent({ name: 'VDialog' }) };
}

it('locks immediately, closes only on true, retries a failed refresh without repeating the write', async () => {
  const submit = vi.fn().mockResolvedValue(true);
  const { wrapper, form, axios, dialog } = await open(submit);
  axios.get.mockRejectedValueOnce(new Error('offline'));
  form.vm.$emit('submit', { name: 'test' });
  form.vm.$emit('submit', { name: 'test' });
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith({ name: 'test' }, { action: 'create' });
  await flushTable();
  expect(dialog.props('modelValue')).toBe(false);
  expect(axios.post).not.toHaveBeenCalled();
  expect(axios.get).toHaveBeenCalledTimes(1);
  await wrapper.get('.data-table-error .ui-state__button').trigger('click');
  await flushTable();
  expect(axios.get).toHaveBeenCalledTimes(2);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(wrapper.find('.data-table-error').exists()).toBe(false);
  wrapper.unmount();
});

it('keeps form open on failures and cancellation and clears feedback for the next attempt', async () => {
  const submit = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockRejectedValueOnce(new Error('internal'))
    .mockResolvedValueOnce({ fieldErrors: { name: ['required'] }, formError: 'summary' })
    .mockResolvedValueOnce('cancelled');
  const { form, dialog, axios, wrapper } = await open(submit);
  for (let i = 0; i < 4; i++) {
    await form.trigger('click');
    await flushTable();
    expect(dialog.props('modelValue')).toBe(true);
    expect(form.props('loading')).toBe(false);
    if (i < 2) expect(form.props('formError')).toBeTruthy();
    if (i === 2) expect(form.props('fieldErrors')).toEqual({ name: ['required'] });
    if (i === 3) expect(form.props('formError')).toBe('');
  }
  expect(axios.get).not.toHaveBeenCalled();
  wrapper.unmount();
});

it('preserves the parent-owned event if both options are provided', async () => {
  const submit = vi.fn();
  const { form, wrapper } = await open(submit, { formOwnsSubmit: true });
  await form.trigger('click');
  expect(wrapper.emitted('form-submit')).toEqual([[{ name: 'test' }]]);
  expect(submit).not.toHaveBeenCalled();
  wrapper.unmount();
});

it.each(['switch', 'unmount'])('ignores late commits after %s', async (action) => {
  let finish!: () => void;
  const handler = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        finish = () => resolve(true);
      })
  );
  const { wrapper, form, dialog, axios } = await open(handler);
  await form.trigger('click');
  expect(dialog.props('persistent')).toBe(true);
  expect(form.props('loading')).toBe(true);
  if (action === 'switch') {
    await wrapper.setProps({ apiResource: '/other' });
    await flushTable();
    await findActionButton(wrapper, 'ایجاد')!.trigger('click');
  } else wrapper.unmount();
  finish();
  await flushTable();
  expect(axios.get).not.toHaveBeenCalled();
  if (action === 'switch') {
    expect(dialog.props('modelValue')).toBe(true);
    wrapper.unmount();
  }
});

it('maps a complete list, keeps previous rows on malformed data and allows retry', async () => {
  const axios = createAxiosMock();
  axios.get
    .mockResolvedValueOnce({ data: { rows: [{ id: 1, name: 'First' }] } })
    .mockResolvedValueOnce({ data: {} })
    .mockResolvedValueOnce({ data: { rows: [{ id: 2, name: 'Next' }] } });
  const { wrapper } = await mountDataTable({
    axios,
    props: { autoFetch: true, dataMode: 'client', responseMapper: (body: { rows: unknown }) => body.rows }
  });
  await flushTable();
  expect(wrapper.text()).toContain('First');
  const vm = wrapper.vm as unknown as { fetchWithResult(): Promise<{ status: string }> };
  expect((await vm.fetchWithResult()).status).toBe('error');
  await flushTable();
  expect(wrapper.text()).toContain('First');
  expect(wrapper.find('tbody [role=alert]').exists()).toBe(true);
  await wrapper.get('.data-table-error .ui-state__button').trigger('click');
  await flushTable();
  expect(wrapper.text()).toContain('Next');
  wrapper.unmount();
});

it('maps page metadata and appended reads', async () => {
  const axios = createAxiosMock();
  for (const [id, name] of ['First', 'Next'].entries()) {
    axios.get.mockResolvedValueOnce({ data: { wrapped: createPaginatedResponse([{ id, name }], id, 1, 2, 2).data } });
  }
  const mapper = vi.fn((body) => body.wrapped);
  const { wrapper } = await mountDataTable({
    axios,
    props: { responseMapper: mapper, autoFetch: true, dataMode: 'server', enableInfiniteScroll: true, pageSize: 1 }
  });
  await flushTable();
  const container = wrapper.get('.data-table-container');
  Object.defineProperties(container.element, { scrollTop: { value: 950 }, scrollHeight: { value: 1000 }, clientHeight: { value: 100 } });
  await container.trigger('scroll');
  await flushTable();
  expect(mapper).toHaveBeenCalledTimes(2);
  expect(wrapper.emitted('page-loaded')).toEqual([
    [{ page: 1, totalPages: 2, totalElements: 2, appended: false }],
    [{ page: 2, totalPages: 2, totalElements: 2, appended: true }]
  ]);
  expect(wrapper.findAll('tbody tr')).toHaveLength(2);
  wrapper.unmount();
});

it('preserves loaded pages and retries the failed append', async () => {
  const axios = createAxiosMock();
  const page = (id: number) => createPaginatedResponse([{ id, name: String(id) }], id, 1, 2, 2);
  axios.get
    .mockResolvedValueOnce(page(0))
    .mockResolvedValueOnce({ data: { content: [] } })
    .mockResolvedValueOnce(page(1));
  const { wrapper } = await mountDataTable({
    axios,
    props: { responseMapper: (body: unknown) => body, autoFetch: true, dataMode: 'server', enableInfiniteScroll: true, pageSize: 1 }
  });
  await flushTable();
  const container = wrapper.get('.data-table-container');
  Object.defineProperties(container.element, { scrollTop: { value: 950 }, scrollHeight: { value: 1000 }, clientHeight: { value: 100 } });
  await container.trigger('scroll');
  await flushTable();
  expect(wrapper.findAll('tbody tr')).toHaveLength(2);
  await wrapper.get('.data-table-error .ui-state__button').trigger('click');
  await flushTable();
  expect(axios.get.mock.calls.map((call) => call[1].params.page)).toEqual([0, 1, 1]);
  expect(wrapper.findAll('tbody tr')).toHaveLength(2);
  wrapper.unmount();
});

it('does not map a stale response or replace rows from the new source', async () => {
  const axios = createAxiosMock();
  let complete!: () => void;
  axios.get
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = () => resolve({ data: [] });
        })
    )
    .mockResolvedValueOnce({ data: [{ id: 2, name: 'Current' }] });
  const mapper = vi.fn((body) => body);
  const { wrapper } = await mountDataTable({ axios, props: { responseMapper: mapper, dataMode: 'client', autoFetch: true } });
  await wrapper.setProps({ apiResource: '/current' });
  await flushTable();
  complete();
  await flushTable();
  expect(wrapper.emitted('page-loaded')).toBeUndefined();
  expect(mapper).toHaveBeenCalledTimes(1);
  expect(wrapper.text()).toContain('Current');
  wrapper.unmount();
});

it('passes the captured edit key and rejects edits after replacing rows', async () => {
  const submitHandler = vi.fn().mockResolvedValue(false);
  const { wrapper } = await mountDataTable({
    props: { items: [{ id: 0, name: 'Row' }], formComponent: Form, submitHandler, actions: ['edit'] }
  });
  await findActionButton(wrapper, 'ویرایش')!.trigger('click');
  await flushTable();
  const form = wrapper.getComponent(Form);
  form.vm.$emit('submit', { name: 'Edited' });
  await flushTable();
  expect(submitHandler).toHaveBeenCalledWith({ name: 'Edited' }, { action: 'edit', key: 0 });
  await wrapper.setProps({ items: [{ id: 1, name: 'Other' }] });
  form.vm.$emit('submit', { name: 'Stale' });
  expect(submitHandler).toHaveBeenCalledTimes(1);
  wrapper.unmount();
});

it('reports accepted page totals only, including an empty page without number or size', async () => {
  const axios = createAxiosMock();
  let resolveFirst!: (result: unknown) => void;
  axios.get
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
    )
    .mockResolvedValueOnce({ data: { count: 0 } })
    .mockResolvedValueOnce({ data: { count: -1 } });
  const responseMapper: TableResponseMapper = (body) => {
    const total = (body as { count: number }).count;
    return { content: [], page: { totalPages: total, totalElements: total } };
  };
  const { wrapper } = await mountDataTable({ axios, props: { responseMapper, dataMode: 'server', autoFetch: true, showPagination: true } });
  try {
    await wrapper.setProps({ apiResource: '/current' });
    await flushTable();
    resolveFirst({ data: { count: 7 } });
    await flushTable();
    const vm = wrapper.vm as unknown as { fetchWithResult(): Promise<{ status: string }> };
    expect((await vm.fetchWithResult()).status).toBe('error');
    expect(wrapper.emitted('page-loaded')).toEqual([[{ page: 1, totalPages: 0, totalElements: 0, appended: false }]]);
  } finally {
    wrapper.unmount();
  }
});
