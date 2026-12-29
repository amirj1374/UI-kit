import { describe, expect, it, vi } from 'vitest';
import { findActionButton, flushTable, mountDataTable } from './harness';

const rows = [
  { id: 0, name: 'Zero' },
  { id: 2, name: 'Two' }
];
const groupProps = { items: rows, selectable: true, multiSelect: true, enableGroupDelete: true, selectedItems: [rows[0]] };

function confirmButton(label: string) {
  const button = [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === label);
  expect(button).toBeDefined();
  return button!;
}

describe('table-owned mutations', () => {
  it.each([
    ['create', 'ایجاد', 'ایجاد', 'post'],
    ['edit', 'ویرایش', 'ذخیره', 'put'],
    ['delete', 'حذف', 'حذف', 'delete'],
    ['bulk', 'حذف گروهی', 'حذف 1 آیتم', 'delete']
  ] as const)('locks %s synchronously and releases after failure', async (action, open, confirm, method) => {
    const { wrapper, axios } = await mountDataTable({ props: action === 'bulk' ? groupProps : { items: rows, actions: [action] } });
    let reject!: () => void;
    axios[method].mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = () => fail(new Error('retry'));
      })
    );
    await findActionButton(wrapper, open)!.trigger('click');
    await flushTable();
    const button = confirmButton(confirm);
    button.click();
    button.click();
    await flushTable();
    expect(axios[method]).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
    expect(axios.get).not.toHaveBeenCalled();
    reject();
    await flushTable();
    expect(button.disabled).toBe(false);
    button.click();
    await flushTable();
    expect(axios[method]).toHaveBeenCalledTimes(2);
    expect(axios.get).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });
});

describe('bulk confirmation', () => {
  it.each([true, false])('invalidates replaced rows even when bulkMode=%s', async (bulkMode) => {
    const { wrapper, axios } = await mountDataTable({ props: { ...groupProps, bulkMode } });
    await findActionButton(wrapper, 'حذف گروهی')!.trigger('click');
    await flushTable();
    const button = confirmButton('حذف 1 آیتم');
    await wrapper.setProps({ items: [{ id: 0, name: 'Changed' }] });
    await flushTable();
    button.click();
    await flushTable();
    expect(axios.delete).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('انتخاب معتبر نیست');
    wrapper.unmount();
  });
  it.each([{ selection: [] }, { selection: [rows[1]] }])('invalidates changed selection %j', async ({ selection }) => {
    const { wrapper, axios } = await mountDataTable({ props: groupProps });
    await findActionButton(wrapper, 'حذف گروهی')!.trigger('click');
    await flushTable();
    const button = confirmButton('حذف 1 آیتم');
    await wrapper.setProps({ selectedItems: selection });
    await flushTable();
    button.click();
    expect(axios.delete).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('انتخاب معتبر نیست');
    wrapper.unmount();
  });
  it.each(['', ' ', 'a,b', Number.NaN, 99])('rejects invalid or absent key %s', async (id) => {
    const selected = { id, name: 'Invalid' };
    const { wrapper, axios } = await mountDataTable({
      props: { ...groupProps, items: id === 99 ? rows : [selected], selectedItems: [selected] }
    });
    await findActionButton(wrapper, 'حذف گروهی')!.trigger('click');
    await flushTable();
    expect(document.body.textContent).toContain('انتخاب معتبر نیست');
    expect(axios.delete).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it('deduplicates keys, preserves zero and encodes special characters', async () => {
    const extra = { id: 'a&b', name: 'Extra' };
    const { wrapper, axios } = await mountDataTable({
      props: { ...groupProps, items: [...rows, extra], selectedItems: [rows[0], rows[0], extra] }
    });
    await findActionButton(wrapper, 'حذف گروهی')!.trigger('click');
    await flushTable();
    confirmButton('حذف 2 آیتم').click();
    await flushTable();
    expect(axios.delete).toHaveBeenCalledWith('/api/items/?ids=0,a%26b');
    wrapper.unmount();
  });
});

describe('row identity and refresh results', () => {
  it.each([undefined, null, '', '  ', Number.NaN, Infinity, '..'])('rejects invalid path key %s', async (id) => {
    const { wrapper, axios } = await mountDataTable({ props: { items: [{ id }], actions: ['delete'] } });
    await findActionButton(wrapper, 'حذف')!.trigger('click');
    await flushTable();
    expect(axios.delete).not.toHaveBeenCalled();
    expect(document.querySelector('.v-dialog--active')).toBeNull();
    wrapper.unmount();
  });
  it.each(['edit', 'delete'] as const)('rejects stale %s after replacement', async (action) => {
    const { wrapper, axios } = await mountDataTable({ props: { items: rows, actions: [action] } });
    await findActionButton(wrapper, action === 'edit' ? 'ویرایش' : 'حذف')!.trigger('click');
    await flushTable();
    await wrapper.setProps({ items: [{ id: 0, name: 'replacement' }] });
    confirmButton(action === 'edit' ? 'ذخیره' : 'حذف').click();
    await flushTable();
    expect(axios.delete).not.toHaveBeenCalled();
    expect(axios.put).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it('prevents a changed form id from reaching PUT', async () => {
    const { wrapper, axios } = await mountDataTable({ props: { items: rows, actions: ['edit'] } });
    await findActionButton(wrapper, 'ویرایش')!.trigger('click');
    await flushTable();
    (wrapper.vm as unknown as { formModel: { id: number } }).formModel.id = 2;
    confirmButton('ذخیره').click();
    await flushTable();
    expect(axios.put).not.toHaveBeenCalled();
    wrapper.unmount();
  });
  it('encodes a nested path key and distinguishes committed delete from failed refresh', async () => {
    const { wrapper, axios } = await mountDataTable({
      props: { items: [{ meta: { id: 'a/b?c' } }], uniqueKey: 'meta.id', actions: ['delete'] }
    });
    axios.get.mockRejectedValueOnce(new Error('offline'));
    await findActionButton(wrapper, 'حذف')!.trigger('click');
    await flushTable();
    confirmButton('حذف').click();
    await flushTable();
    expect(axios.delete).toHaveBeenCalledWith('/api/items/a%2Fb%3Fc');
    await vi.waitFor(() => expect(wrapper.find('[role=alert]').text()).toContain('تغییرات ثبت شد'));
    const vm = wrapper.vm as unknown as { fetchWithResult(): Promise<{ status: string }> };
    await expect(vm.fetchWithResult()).resolves.toMatchObject({ status: 'success' });
    expect(axios.delete).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });
});
