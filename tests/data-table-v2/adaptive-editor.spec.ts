import { describe, expect, it } from 'vitest';
import { findActionButton, flushTable, mountDataTable } from './harness';

describe('table editor adaptive structure', () => {
  it('renders the generated editor in an adaptive form with the existing dialog actions', async () => {
    const { wrapper } = await mountDataTable({ props: { actions: ['create'] } });
    await findActionButton(wrapper, 'ایجاد')!.trigger('click');
    await flushTable();
    const dialog = document.querySelector('[aria-label="ایجاد یا ویرایش ردیف"]');
    expect(dialog?.querySelector('.app-form [data-section-id="table-editor"]')).not.toBeNull();
    expect(dialog?.querySelectorAll('[data-test="app-form-submit"]').length).toBe(0);
    expect([...dialog!.querySelectorAll('button')].some((button) => button.textContent?.trim() === 'ایجاد')).toBe(true);
    wrapper.unmount();
  });
});
