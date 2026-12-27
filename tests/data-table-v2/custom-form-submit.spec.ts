import { defineComponent, markRaw } from 'vue';
import { describe, expect, it } from 'vitest';
import { findActionButton, flushTable, mountDataTable } from './harness';

describe('custom form submission', () => {
  it('passes props and forwards the form payload without making a request', async () => {
    const Form = markRaw(
      defineComponent({
        props: ['modelValue', 'options'],
        emits: ['submit', 'update:modelValue'],
        template: '<button data-test="submit-form" @click="$emit(\'submit\', { value: options[0] })">Submit</button>'
      })
    );
    const { wrapper, axios } = await mountDataTable({
      props: { actions: ['create'], formComponent: Form, formOwnsSubmit: true, formProps: { options: ['example'] } }
    });
    await findActionButton(wrapper, 'ایجاد')!.trigger('click');
    await flushTable();
    expect(wrapper.emitted('form-open')).toEqual([[]]);
    await wrapper.setProps({ formSubmitting: true });
    expect(wrapper.findComponent({ name: 'VDialog' }).props('persistent')).toBe(true);
    const button = document.querySelector<HTMLButtonElement>('[data-test="submit-form"]');
    expect(button).not.toBeNull();
    button!.click();
    await flushTable();
    expect(wrapper.emitted('form-submit')).toEqual([[{ value: 'example' }]]);
    expect(axios.post).not.toHaveBeenCalled();
    expect([...document.querySelectorAll('button')].filter((item) => item.textContent?.trim() === 'ایجاد')).toHaveLength(0);
    (wrapper.vm as unknown as { closeDialog: () => void }).closeDialog();
    await flushTable();
    wrapper.unmount();
  });
});
