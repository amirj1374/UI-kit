import { defineComponent, markRaw } from 'vue';
import { it, expect, vi } from 'vitest';
import AppForm from '@/components/form/AppForm.vue';
import FormSection from '@/components/form/FormSection.vue';
import { mountDataTable, flushTable, findActionButton } from './harness';

const Editor = markRaw(
  defineComponent({
    components: { AppForm, FormSection },
    props: ['modelValue', 'label', 'loading', 'formError', 'fieldErrors'],
    emits: ['submit'],
    template:
      '<AppForm @submit="$emit(\'submit\',modelValue)"><FormSection id="name" title="Name"><span data-label>{{label}} {{modelValue.name}}</span></FormSection></AppForm>'
  })
);
const rows = [{ id: 0, name: 'Zero' }];
function dialog() {
  return document.querySelector<HTMLElement>('.adaptive-dialog')!;
}
function action(text: string) {
  const button = [...dialog().querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  expect(button).toBeDefined();
  button!.click();
}
it('selects separate create and edit forms, keeps one footer and passes the edit key', async () => {
  const submitHandler = vi.fn().mockResolvedValue(false);
  const { wrapper, axios } = await mountDataTable({
    props: {
      items: rows,
      actions: ['create', 'edit'],
      submitHandler,
      createForm: { title: 'New', size: 'md', component: Editor, props: { label: 'create' } },
      editForm: { title: 'Edit', size: 'lg', component: Editor, props: { label: 'edit' } }
    }
  });
  try {
    await findActionButton(wrapper, 'ایجاد')!.trigger('click');
    await flushTable();
    expect(dialog().textContent).toContain('New');
    expect(dialog().querySelector('[data-label]')?.textContent).toContain('create');
    expect(dialog().querySelectorAll('form')).toHaveLength(1);
    expect(dialog().querySelectorAll('.ui-form-actions--center button')).toHaveLength(2);
    expect(dialog().querySelector('.app-adaptive-section__title--hidden')).toBeTruthy();
    expect(dialog().parentElement?.style.maxWidth).toBe('720px');
    action('انصراف');
    await flushTable();
    expect(submitHandler).not.toHaveBeenCalled();
    await findActionButton(wrapper, 'ویرایش')!.trigger('click');
    await flushTable();
    expect(dialog().parentElement?.style.maxWidth).toBe('960px');
    expect(dialog().querySelector('[data-label]')?.textContent).toContain('edit Zero');
    action('ذخیره');
    await flushTable();
    expect(submitHandler).toHaveBeenCalledWith(expect.objectContaining({ id: 0 }), { action: 'edit', key: 0 });
    expect(axios.put).not.toHaveBeenCalled();
  } finally {
    wrapper.unmount();
  }
});
it('renders inline filters without an extra save action', async () => {
  const { wrapper } = await mountDataTable({ props: { inlineFilter: true } });
  expect(wrapper.find('.lookup-inline-filter .app-form [data-section-id="inline-filter"] form').exists()).toBe(true);
  expect(wrapper.find('.lookup-inline-filter .app-form__footer').exists()).toBe(false);
  wrapper.unmount();
});
it('keeps generated filters in one adaptive section with reset, apply and cancel', async () => {
  const { wrapper } = await mountDataTable({ props: { actions: ['filter'], filterForm: { title: 'Search', size: 'sm' } } });
  try {
    await findActionButton(wrapper, 'فیلتر')!.trigger('click');
    await flushTable();
    expect(dialog().querySelector('[data-section-id="table-filter"] form')).toBeTruthy();
    expect(dialog().querySelectorAll('.ui-form-actions--center button')).toHaveLength(3);
    expect(dialog().textContent).toContain('Search');
    action('پاک‌کردن فیلترها');
    await flushTable();
    expect(document.querySelector('.v-dialog--active')).toBeNull();
  } finally {
    wrapper.unmount();
  }
});
it('shows a view without write actions', async () => {
  const { wrapper, axios } = await mountDataTable({
    props: { items: rows, actions: ['view'], viewForm: { title: 'Details', component: Editor, size: 'full' } }
  });
  try {
    await findActionButton(wrapper, 'نمایش')!.trigger('click');
    await flushTable();
    expect(dialog().textContent).toContain('Zero');
    expect(dialog().querySelector('.ui-form-actions--center')).toBeTruthy();
    expect(dialog().querySelector('[data-test="dialog-submit"]')).toBeNull();
    expect(dialog().closest('.v-dialog--fullscreen')).toBeTruthy();
    action('بستن');
    await flushTable();
    expect(axios.put).not.toHaveBeenCalled();
  } finally {
    wrapper.unmount();
  }
});

it('applies a custom filter independently of the create editor', async () => {
  const Filter = markRaw(
    defineComponent({
      components: { AppForm, FormSection },
      emits: ['apply'],
      props: ['modelValue'],
      template: `<AppForm @submit="$emit('apply',{name:'Only'})"><FormSection id="search" title="Search"><span>Filter</span></FormSection></AppForm>`
    })
  );
  const { wrapper, axios } = await mountDataTable({
    props: { actions: ['create', 'filter'], createForm: { component: Editor }, filterForm: { component: Filter } }
  });
  try {
    await findActionButton(wrapper, 'فیلتر')!.trigger('click');
    await flushTable();
    expect(dialog().querySelector('[data-section-id="search"]')).toBeTruthy();
    expect(dialog().querySelector('[data-label]')).toBeNull();
    action('اعمال فیلتر');
    await flushTable();
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get.mock.calls[0][1].params).toMatchObject({ name: 'Only' });
    expect(axios.post).not.toHaveBeenCalled();
  } finally {
    wrapper.unmount();
  }
});

it('preserves step navigation and prevents dismissal while a managed submission is pending', async () => {
  const Steps = markRaw(
    defineComponent({
      components: { AppForm, FormSection },
      props: ['modelValue', 'loading', 'formError', 'fieldErrors'],
      emits: ['submit'],
      template: `<AppForm presentation="stepper" @submit="$emit('submit',modelValue)"><FormSection id="a" title="First"/><FormSection id="b" title="Last"/></AppForm>`
    })
  );
  let finish!: (value: boolean) => void;
  const submitHandler = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      })
  );
  const { wrapper } = await mountDataTable({ props: { actions: ['create'], createForm: { component: Steps }, submitHandler } });
  try {
    await findActionButton(wrapper, 'ایجاد')!.trigger('click');
    await flushTable();
    expect(dialog().querySelector('[data-test="dialog-submit"]')).toBeNull();
    dialog().querySelector<HTMLButtonElement>('[data-test="app-form-next"]')!.click();
    await flushTable();
    const submit = dialog().querySelector<HTMLButtonElement>('[data-test="dialog-submit"]')!;
    submit.click();
    submit.click();
    await flushTable();
    expect(submitHandler).toHaveBeenCalledTimes(1);
    expect(dialog().querySelector<HTMLButtonElement>('.v-card-title button')!.disabled).toBe(true);
    expect(submit.disabled).toBe(true);
    finish(false);
    await flushTable();
    expect(submit.disabled).toBe(false);
  } finally {
    wrapper.unmount();
  }
});
