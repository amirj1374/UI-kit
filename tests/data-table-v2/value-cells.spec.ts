import { it, expect, vi } from 'vitest';
import { ref } from 'vue';
import { flushTable, mountDataTable } from './harness';
import TableValueCell from '@/components/shared/data-table-v2/components/TableValueCell.vue';

it.each([undefined, 'group'])(
  'renders short values without tooltip instances and computes each displayed value once per render (%s)',
  async (groupBy) => {
    const formatter = vi.fn((value: unknown) => String(value));
    const { wrapper } = await mountDataTable({
      props: {
        groupBy,
        defaultExpanded: true,
        items: [{ id: 1, group: 'X', profile: { name: 'A' } }],
        headers: [{ key: 'profile.name', title: 'Profile', width: 200, formatter }]
      }
    });
    await flushTable();
    const cell = wrapper.getComponent(TableValueCell);
    expect(cell.text()).toContain('A');
    expect(cell.findComponent({ name: 'VTooltip' }).exists()).toBe(false);
    formatter.mockClear();
    await wrapper.setProps({ items: [{ id: 1, group: 'X', profile: { name: 'B' } }] });
    await flushTable();
    expect(wrapper.getComponent(TableValueCell).text()).toContain('B');
    expect(formatter).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  }
);

it('preserves long text in previews and respects explicit truncation overrides', async () => {
  const value = 'abcdefghijklmno';
  const { wrapper } = await mountDataTable({
    props: {
      enableTextTruncation: true,
      maxTextLength: 3,
      items: [{ id: 0, name: value, code: value }],
      headers: [
        { title: 'Name', key: 'name', width: 50 },
        { title: 'Code', key: 'code', width: 300, truncate: false }
      ]
    }
  });
  const [short, full] = wrapper.findAllComponents(TableValueCell);
  expect(short.getComponent({ name: 'VTooltip' }).props('text')).toBe(value);
  expect(short.text()).toContain('abc...');
  expect(full.text()).toBe(value);
  await short.get('.truncated-text').trigger('click');
  await flushTable();
  expect(document.body.textContent).toContain(value);
  wrapper.unmount();
});

it('resolves default refs and tolerates a throwing default', async () => {
  const { wrapper } = await mountDataTable({
    props: {
      actions: ['create'],
      headers: [
        { key: 'a', title: 'A', defaultValue: ref(12) },
        {
          key: 'b',
          title: 'B',
          defaultValue: () => {
            throw new Error('test');
          }
        }
      ]
    }
  });
  await wrapper.get('.action-buttons button').trigger('click');
  await flushTable();
  expect((wrapper.vm as unknown as { formModel: { a: number } }).formModel.a).toBe(12);
  wrapper.unmount();
});
