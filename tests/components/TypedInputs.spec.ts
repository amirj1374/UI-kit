import { expect, it } from 'vitest';
import { nextTick } from 'vue';
import { mountWithApp } from '../utils/mount';
import CustomAutocomplete from '@/components/shared/CustomAutocomplete.vue';
const item = { id: 0, name: 'Zero' };
it.each([0, null])('emits single selection %s without coercion', async (value) => {
  const { wrapper } = mountWithApp(CustomAutocomplete, {
    props: { items: [item], modelValue: 1, itemTitle: (row: typeof item) => row.name, itemValue: 'id' }
  });
  wrapper.getComponent({ name: 'VAutocomplete' }).vm.$emit('update:modelValue', value);
  await nextTick();
  expect(wrapper.emitted('update:modelValue')).toEqual([[value]]);
  wrapper.unmount();
});
it('preserves multiple object selections', async () => {
  const { wrapper } = mountWithApp(CustomAutocomplete, {
    props: { items: [item], modelValue: [], multiple: true, returnObject: true, itemTitle: 'name', itemValue: 'id' }
  });
  wrapper.getComponent({ name: 'VAutocomplete' }).vm.$emit('update:modelValue', [item]);
  await nextTick();
  expect(wrapper.emitted('update:modelValue')).toEqual([[[item]]]);
  wrapper.unmount();
});
