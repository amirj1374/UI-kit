import { defineComponent, h, ref } from 'vue';
import { describe, expect, it } from 'vitest';
import MoneyInput from '@/components/shared/MoneyInput.vue';
import { mountWithApp } from '../utils/mount';

const mountMoney = (modelValue: number | null | undefined) =>
  mountWithApp(MoneyInput, { props: { modelValue: modelValue as number, label: 'Amount' } }).wrapper;

const inputValue = (wrapper: ReturnType<typeof mountMoney>) => (wrapper.get('input').element as HTMLInputElement).value;

describe('MoneyInput', () => {
  it('displays numeric zero as "0" rather than an empty field', () => {
    expect(inputValue(mountMoney(0))).toBe('0');
  });

  it('displays zero in readonly mode', () => {
    const wrapper = mountWithApp(MoneyInput, { props: { modelValue: 0, readonly: true } }).wrapper;
    expect(inputValue(wrapper)).toBe('0');
  });

  it('keeps null and undefined values empty', () => {
    expect(inputValue(mountMoney(null))).toBe('');
    expect(inputValue(mountMoney(undefined))).toBe('');
  });

  it('formats positive amounts with thousands separators', () => {
    expect(inputValue(mountMoney(1234567))).toBe('1,234,567');
    expect(inputValue(mountMoney(5))).toBe('5');
  });

  it('updates the display when the model changes to and from zero', async () => {
    const wrapper = mountMoney(1000);
    expect(inputValue(wrapper)).toBe('1,000');
    await wrapper.setProps({ modelValue: 0 });
    expect(inputValue(wrapper)).toBe('0');
    await wrapper.setProps({ modelValue: 2500 });
    expect(inputValue(wrapper)).toBe('2,500');
  });

  it('emits numbers stripped of separators (emit contract unchanged)', async () => {
    const typed = mountMoney(undefined);
    await typed.get('input').setValue('12,345');
    expect(typed.emitted('update:modelValue')).toEqual([[12345]]);

    const zero = mountMoney(undefined);
    await zero.get('input').setValue('0');
    expect(zero.emitted('update:modelValue')).toEqual([[0]]);

    const cleared = mountMoney(500);
    await cleared.get('input').setValue('');
    expect(cleared.emitted('update:modelValue')).toEqual([[0]]);
  });
});

describe('MoneyInput emptyValue (opt-in nullable mode)', () => {
  // v-model host so the parent state round-trips like a real consumer.
  const mountBound = (initial: number | null | undefined, emptyValue?: number | null) => {
    const model = ref<number | null | undefined>(initial);
    const Host = defineComponent({
      setup: () => () =>
        h(MoneyInput, {
          modelValue: model.value as number,
          'onUpdate:modelValue': (value: number | null) => (model.value = value),
          ...(emptyValue === undefined ? {} : { emptyValue })
        })
    });
    const wrapper = mountWithApp(Host).wrapper;
    const input = () => wrapper.get('input');
    return { model, input, shown: () => (input().element as HTMLInputElement).value };
  };

  it('defaults to emitting 0 on clear (backward compatible)', async () => {
    const { model, input, shown } = mountBound(500);
    await input().setValue('');
    expect(model.value).toBe(0);
    expect(shown()).toBe('0');
  });

  it('emits null on clear and shows an empty field when emptyValue is null', async () => {
    const { model, input, shown } = mountBound(500, null);
    await input().setValue('');
    expect(model.value).toBeNull();
    expect(shown()).toBe('');
  });

  it('keeps an explicitly entered 0 distinct from empty in nullable mode', async () => {
    const { model, input, shown } = mountBound(null, null);
    expect(shown()).toBe('');
    await input().setValue('0');
    expect(model.value).toBe(0);
    expect(shown()).toBe('0');
    await input().setValue('');
    expect(model.value).toBeNull();
    await input().setValue('3,200');
    expect(model.value).toBe(3200);
    expect(shown()).toBe('3,200');
  });

  it('emits null when cleared via the clearable control in nullable mode', async () => {
    const model = ref<number | null>(900);
    const Host = defineComponent({
      setup: () => () =>
        h(MoneyInput, {
          modelValue: model.value as number,
          clearable: true,
          emptyValue: null,
          'onUpdate:modelValue': (value: number | null) => (model.value = value)
        })
    });
    const wrapper = mountWithApp(Host).wrapper;
    const clear = wrapper.find('.v-field__clearable [role="button"], .v-field__clearable .v-icon');
    expect(clear.exists()).toBe(true);
    await clear.trigger('click');
    expect(model.value).toBeNull();
  });
});
