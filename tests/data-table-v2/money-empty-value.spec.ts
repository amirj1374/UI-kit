import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VueWrapper } from '@vue/test-utils';
import { createAxiosMock, findActionButton, flushTable, mountDataTable } from './harness';
import type { Header } from '@/types/componentTypes/DataTableTypes';

// Regression coverage for A1b: an explicit 0 is a real amount, while a cleared
// money *filter* must deactivate instead of silently filtering on 0. Create/edit
// forms keep the legacy contract (cleared amount submits 0).

const moneyHeaders: Header[] = [
  { title: 'Name', key: 'name' },
  { title: 'Amount', key: 'amount', type: 'money' }
];

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

interface InlineFilterSlotProps {
  applyFilter: () => void;
  filterModel: Record<string, unknown>;
}

interface TableApi {
  getFilters: () => Record<string, unknown>;
  formModel: Record<string, unknown>;
}

const tableApi = (wrapper: VueWrapper) => wrapper.vm as unknown as TableApi;
const moneyInput = (wrapper: VueWrapper) => wrapper.findComponent({ name: 'MoneyInput' });
const moneyField = (wrapper: VueWrapper) => moneyInput(wrapper).find('input');
const displayed = (wrapper: VueWrapper) => (moneyField(wrapper).element as HTMLInputElement).value;

async function clickTeleportedButton(label: string) {
  const button = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
  expect(button).toBeDefined();
  button!.click();
  await flushTable();
}

describe('CustomDataTableV2 money inline filter', () => {
  async function mountInline() {
    vi.useFakeTimers();
    const axios = createAxiosMock();
    let slotProps: InlineFilterSlotProps | undefined;
    const mounted = await mountDataTable({
      axios,
      props: { inlineFilter: true, headers: moneyHeaders },
      slots: {
        'inline-filter-actions': (props: InlineFilterSlotProps) => {
          slotProps = props;
          return 'filters';
        }
      }
    });
    const apply = async () => {
      axios.get.mockClear();
      slotProps!.applyFilter();
      await vi.advanceTimersByTimeAsync(300);
      return axios.get.mock.calls.at(-1)?.[1]?.params;
    };
    return { ...mounted, axios, apply, filterModel: () => slotProps!.filterModel };
  }

  it('opts the inline money filter into nullable empty values', async () => {
    const { wrapper } = await mountInline();
    expect(moneyInput(wrapper).props('emptyValue')).toBeNull();
  });

  it('treats explicit 0 as an active filter and displays it', async () => {
    const { wrapper, apply } = await mountInline();
    await moneyField(wrapper).setValue('0');
    expect(await apply()).toEqual({ amount: 0, page: 0, size: 10 });
    expect(displayed(wrapper)).toBe('0');
  });

  it('deactivates the filter when the money field is cleared', async () => {
    const { wrapper, apply, filterModel } = await mountInline();
    await moneyField(wrapper).setValue('2,500');
    expect(await apply()).toEqual({ amount: 2500, page: 0, size: 10 });

    await moneyField(wrapper).setValue('');
    expect(filterModel().amount).toBeNull();
    expect(await apply()).toEqual({ page: 0, size: 10 });
    expect(displayed(wrapper)).toBe('');
  });

  it('clears from 0 and accepts a re-entered value', async () => {
    const { wrapper, apply } = await mountInline();
    await moneyField(wrapper).setValue('0');
    await moneyField(wrapper).setValue('');
    expect(await apply()).toEqual({ page: 0, size: 10 });
    await moneyField(wrapper).setValue('1,500');
    expect(await apply()).toEqual({ amount: 1500, page: 0, size: 10 });
    expect(displayed(wrapper)).toBe('1,500');
  });
});

describe('CustomDataTableV2 money filter dialog', () => {
  it('opts the dialog money filter into nullable empty values and drops a cleared filter', async () => {
    vi.useFakeTimers();
    const axios = createAxiosMock();
    const { wrapper } = await mountDataTable({ axios, props: { headers: moneyHeaders, actions: ['filter'] } });
    await findActionButton(wrapper, 'فیلتر')!.trigger('click');
    await flushTable();

    expect(moneyInput(wrapper).props('emptyValue')).toBeNull();

    await moneyField(wrapper).setValue('0');
    expect(tableApi(wrapper).getFilters()).toEqual({ amount: 0 });

    await moneyField(wrapper).setValue('');
    expect(tableApi(wrapper).getFilters()).toEqual({});

    axios.get.mockClear();
    await clickTeleportedButton('اعمال فیلتر');
    await vi.advanceTimersByTimeAsync(300);
    expect(axios.get).toHaveBeenCalledWith('/api/items', { signal: expect.any(AbortSignal), params: { page: 0, size: 10 } });
  });
});

describe('CustomDataTableV2 money create/edit submission (legacy contract preserved)', () => {
  const openEdit = async (row: Record<string, unknown>) => {
    const axios = createAxiosMock();
    const mounted = await mountDataTable({ axios, props: { headers: moneyHeaders, items: [row], actions: ['edit'] } });
    await findActionButton(mounted.wrapper, 'ویرایش')!.trigger('click');
    await flushTable();
    return { ...mounted, axios };
  };

  it('keeps the default emptyValue (0) in the create/edit form', async () => {
    const { wrapper } = await openEdit({ id: 1, name: 'A', amount: 500 });
    expect(moneyInput(wrapper).props('emptyValue')).toBe(0);
  });

  it('displays and submits an existing zero amount unchanged', async () => {
    const row = { id: 1, name: 'Zero', amount: 0 };
    const { wrapper, axios } = await openEdit(row);
    expect(displayed(wrapper)).toBe('0');
    await clickTeleportedButton('ذخیره');
    expect(axios.put).toHaveBeenCalledWith('/api/items', row);
  });

  it('stores 0 when the amount is cleared and submits a re-entered amount as a number', async () => {
    const { wrapper, axios } = await openEdit({ id: 1, name: 'A', amount: 500 });
    await moneyField(wrapper).setValue('');
    expect(tableApi(wrapper).formModel.amount).toBe(0);
    await moneyField(wrapper).setValue('7,000');
    await clickTeleportedButton('ذخیره');
    expect(axios.put).toHaveBeenCalledWith('/api/items', { id: 1, name: 'A', amount: 7000 });
  });

  it('submits a cleared amount as 0', async () => {
    const { wrapper, axios } = await openEdit({ id: 1, name: 'A', amount: 500 });
    await moneyField(wrapper).setValue('');
    await clickTeleportedButton('ذخیره');
    expect(axios.put).toHaveBeenCalledWith('/api/items', { id: 1, name: 'A', amount: 0 });
  });
});
