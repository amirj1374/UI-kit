import { defineComponent, h, nextTick, ref } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import MoneyInput from '@/components/shared/MoneyInput.vue';
import { mountWithApp } from '../utils/mount';

// MoneyInput validation contract: consumer `rules` receive the NUMERIC amount (null when empty),
// never the formatted display text. Prerequisite for the Adaptive Form System (ADR 0001).
type Rule = (value: number | null) => true | string;

const required: Rule = (value) => (value !== null && value !== undefined) || 'required';
const min =
  (limit: number): Rule =>
  (value) =>
    value === null || value >= limit || `min ${limit}`;
const max =
  (limit: number): Rule =>
  (value) =>
    value === null || value <= limit || `max ${limit}`;

function mountMoney(initial: number | null | undefined, props: Record<string, unknown> = {}) {
  const model = ref<number | null | undefined>(initial);
  const Host = defineComponent({
    setup: () => () =>
      h(MoneyInput, {
        modelValue: model.value as number,
        'onUpdate:modelValue': (value: number | null) => (model.value = value),
        ...props
      })
  });
  const { wrapper } = mountWithApp(Host);
  const field = () => wrapper.findComponent({ name: 'VTextField' });
  const validate = async (): Promise<string[]> => {
    const errors = (await (field().vm as unknown as { validate: () => Promise<string[]> }).validate()) ?? [];
    await flushPromises();
    return errors;
  };
  const input = () => wrapper.get('input').element as HTMLInputElement;
  return { wrapper, model, validate, input };
}

describe('MoneyInput legacy rules', () => {
  it('passes the formatted display string to existing rules', async () => {
    const rule = vi.fn(() => true as const);
    const { validate } = mountMoney(1234567, { rules: [rule] });
    await validate();
    expect(rule).toHaveBeenLastCalledWith('1,234,567');
  });
});

describe('MoneyInput rules receive the numeric amount', () => {
  it('passes the number for a formatted amount (thousands separators)', async () => {
    const rule = vi.fn(() => true as const);
    const { validate, input } = mountMoney(1234567, { numericRules: [rule] });
    expect(input().value).toBe('1,234,567');
    await validate();
    expect(rule).toHaveBeenLastCalledWith(1234567);
  });

  it('passes the typed amount, not the display text', async () => {
    const rule = vi.fn(() => true as const);
    const { wrapper, model, validate, input } = mountMoney(null, { numericRules: [rule] });
    await wrapper.get('input').setValue('2500000');
    await nextTick();
    expect(model.value).toBe(2500000);
    expect(input().value).toBe('2,500,000');
    await validate();
    expect(rule).toHaveBeenLastCalledWith(2500000);
  });

  it('treats an explicit zero as a value: required passes and the rule sees 0', async () => {
    const rule = vi.fn(required);
    const { validate } = mountMoney(0, { numericRules: [rule] });
    expect(await validate()).toEqual([]);
    expect(rule).toHaveBeenLastCalledWith(0);
  });

  it('passes null for an empty field so required rules fail', async () => {
    const rule = vi.fn(required);
    const { validate, input } = mountMoney(null, { numericRules: [rule] });
    expect(input().value).toBe('');
    expect(await validate()).toEqual(['required']);
    expect(rule).toHaveBeenLastCalledWith(null);
  });

  it('passes null after clearing a nullable field (emptyValue: null)', async () => {
    const rule = vi.fn(required);
    const { wrapper, model, validate } = mountMoney(500, { numericRules: [rule], emptyValue: null });
    await wrapper.get('input').setValue('');
    await nextTick();
    expect(model.value).toBeNull();
    expect(await validate()).toEqual(['required']);
    expect(rule).toHaveBeenLastCalledWith(null);
  });

  it('keeps the sign of negative amounts in display and rules', async () => {
    const rule = vi.fn(min(0));
    const { validate, input } = mountMoney(-1500, { numericRules: [rule] });
    expect(input().value).toBe('-1,500');
    expect(await validate()).toEqual(['min 0']);
    expect(rule).toHaveBeenLastCalledWith(-1500);
  });

  it('groups only the integer part of decimal amounts and passes the exact decimal', async () => {
    const rule = vi.fn(() => true as const);
    const { validate, input } = mountMoney(1234.5678, { numericRules: [rule] });
    expect(input().value).toBe('1,234.5678');
    await validate();
    expect(rule).toHaveBeenLastCalledWith(1234.5678);
  });

  it('evaluates minimum and maximum rules numerically', async () => {
    const rules = [min(1000), max(5_000_000)];
    expect(await mountMoney(500, { numericRules: rules }).validate()).toEqual(['min 1000']);
    expect(await mountMoney(1000, { numericRules: rules }).validate()).toEqual([]);
    expect(await mountMoney(5_000_000, { numericRules: rules }).validate()).toEqual([]);
    expect(await mountMoney(6_000_000, { numericRules: rules }).validate()).toEqual(['max 5000000']);
  });

  it('shows external error messages alongside rules', async () => {
    const { wrapper, validate } = mountMoney(2000, { numericRules: [min(1000)], errorMessages: ['مبلغ از سقف اعتبار بیشتر است'] });
    await validate();
    await nextTick();
    expect(wrapper.text()).toContain('مبلغ از سقف اعتبار بیشتر است');
  });

  it('keeps string and boolean rules unchanged (Vuetify semantics)', async () => {
    expect(await mountMoney(10, { numericRules: ['always invalid'] }).validate()).toEqual(['always invalid']);
    expect(await mountMoney(10, { numericRules: [true] }).validate()).toEqual([]);
  });
});

describe('MoneyInput precision guard', () => {
  it('refuses input beyond Number.MAX_SAFE_INTEGER instead of emitting a rounded amount', async () => {
    const { wrapper, model, input } = mountMoney(123);
    await wrapper.get('input').setValue('90071992547409930');
    await flushPromises();
    expect(model.value).toBe(123);
    expect(input().value).toBe('123');
  });

  it('accepts the largest safe integer exactly', async () => {
    const { wrapper, model } = mountMoney(null);
    await wrapper.get('input').setValue(String(Number.MAX_SAFE_INTEGER));
    await nextTick();
    expect(model.value).toBe(Number.MAX_SAFE_INTEGER);
  });
});
