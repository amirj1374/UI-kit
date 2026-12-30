import { defineAsyncComponent, defineComponent } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ShamsiDatePicker from '@/components/shared/ShamsiDatePicker.vue';

const PickerStub = defineComponent({
  name: 'Vue3PersianDatetimePicker',
  props: ['modelValue', 'disabled', 'range', 'customInput'],
  emits: ['change', 'update:modelValue'],
  template: '<input data-test="picker" :disabled="disabled" />'
});

const TextFieldStub = defineComponent({
  name: 'VTextField',
  props: ['id', 'label', 'modelValue', 'density', 'variant', 'appendInnerIcon', 'rules', 'errorMessages', 'validationValue'],
  template: '<input data-test="date-field" :id="id" />'
});

const mountPicker = (props: Record<string, unknown> = {}) =>
  mount(ShamsiDatePicker, {
    props: { modelValue: '', ...props },
    global: { stubs: { Vue3PersianDatetimePicker: PickerStub, VTextField: TextFieldStub } }
  });

describe('ShamsiDatePicker', () => {
  it.each(['plain', 'outlined', 'filled', 'underlined', 'solo'])('uses only the custom field for %s', (variant) => {
    const wrapper = mountPicker({ variant });
    const field = wrapper.getComponent(TextFieldStub);
    expect(field.props('id')).toBeTruthy();
    expect(field.props('variant')).toBe(variant);
    expect(wrapper.getComponent(PickerStub).props('customInput')).toBe('#' + field.props('id'));
    wrapper.unmount();
  });

  it.each([false, true])('handles clicks before the async picker loads, disabled=%s', async (disabled) => {
    const focus = vi.fn();
    const Picker = defineComponent({ methods: { focus }, template: '<span />' });
    const wrapper = mount(ShamsiDatePicker, {
      global: { components: { Vue3PersianDatetimePicker: defineAsyncComponent(async () => Picker) }, stubs: { VTextField: TextFieldStub } }
    });
    const field = wrapper.getComponent(TextFieldStub);
    field.vm.$emit('click:append-inner');
    field.vm.$emit('click:append-inner');
    expect(focus).not.toHaveBeenCalled();
    await wrapper.setProps({ disabled });
    await flushPromises();
    expect(focus).toHaveBeenCalledTimes(disabled ? 0 : 1);
    wrapper.unmount();
  });
  it('passes disabled state to the underlying picker and supports empty values', () => {
    const wrapper = mountPicker({ disabled: true });
    expect(wrapper.get('input').attributes()).toHaveProperty('disabled');
    expect(wrapper.getComponent(PickerStub).props('modelValue')).toBe('');
  });

  it('forwards validation rules and errors to the inner field, validating the ISO model value', () => {
    const required = (value: unknown) => Boolean(value) || 'required';
    const wrapper = mountPicker({ modelValue: '2026-03-21', rules: [required], errorMessages: ['server error'] });
    const field = wrapper.getComponent(TextFieldStub);
    expect(field.props('rules')).toEqual([required]);
    expect(field.props('errorMessages')).toEqual(['server error']);
    expect(field.props('validationValue')).toBe('2026-03-21');
  });

  it('keeps validation opt-in: no rules or errors are passed by default', () => {
    const field = mountPicker().getComponent(TextFieldStub);
    expect(field.props('rules')).toBeUndefined();
    expect(field.props('errorMessages')).toBeUndefined();
  });

  it('uses a standard text field and forwards the selected field appearance', () => {
    const wrapper = mountPicker({
      label: 'تاریخ سررسید',
      variant: 'filled',
      density: 'compact'
    });

    expect(wrapper.attributes('data-variant')).toBe('filled');
    expect(wrapper.attributes('data-density')).toBe('compact');
    expect(wrapper.getComponent(TextFieldStub).props('label')).toBe('تاریخ سررسید');
    expect(wrapper.getComponent(TextFieldStub).props('variant')).toBe('filled');
    expect(wrapper.getComponent(TextFieldStub).props('density')).toBe('compact');
    expect(wrapper.getComponent(PickerStub).props('customInput')).toBe(`#${wrapper.get('[data-test="date-field"]').attributes('id')}`);
  });

  it('normalizes a valid change to the existing ISO contract', async () => {
    const wrapper = mountPicker();
    await wrapper.getComponent(PickerStub).vm.$emit('change', new Date('2024-03-20T12:00:00Z'));
    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe('2024-03-20T12:00:00.000Z');
  });

  it('emits an empty value for invalid input and preserves valid date-only input', async () => {
    const wrapper = mountPicker({ modelValue: '2024-03-20', outputFormat: 'date-only' });
    expect(wrapper.getComponent(PickerStub).props('modelValue')).toBe('2024-03-20');
    await wrapper.getComponent(PickerStub).vm.$emit('change', 'not-a-date');
    expect(wrapper.emitted('update:modelValue')).toEqual([['']]);
  });
});

it('accepts Moment dates without shifting the calendar day and rejects malformed adapters', () => {
  const wrapper = mountPicker({ outputFormat: 'date-only', type: 'date' });
  const picker = wrapper.getComponent(PickerStub);
  picker.vm.$emit('change', { _isAMomentObject: true, toDate: () => new Date(2026, 0, 2) });
  picker.vm.$emit('change', { _isAMomentObject: true, toDate: () => null });
  picker.vm.$emit('change', { _isAMomentObject: true });
  expect(wrapper.emitted('update:modelValue')).toEqual([['2026-01-02'], [''], ['']]);
  wrapper.unmount();
});
