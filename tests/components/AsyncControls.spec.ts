import { afterEach, describe, it, expect, vi } from 'vitest';
import { nextTick } from 'vue';
import { flushPromises } from '@vue/test-utils';
import { mountWithApp } from '../utils/mount';
import AppForm from '@/components/form/AppForm.vue';
import RemoteAutocomplete from '@/components/shared/RemoteAutocomplete.vue';
afterEach(() => vi.useRealTimers());
describe('RemoteAutocomplete', () => {
  it('joins focus, cancels before debounce, ignores old data and cancels pending timer', async () => {
    vi.useFakeTimers();
    let finish!: () => void;
    const loader = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () => resolve([{ title: 'stale' }]);
          })
      )
      .mockResolvedValue([{ title: 'latest' }]);
    const { wrapper } = mountWithApp(RemoteAutocomplete, { props: { loader } });
    const input = wrapper.getComponent({ name: 'VAutocomplete' });
    input.vm.$emit('update:focused', true);
    input.vm.$emit('update:focused', true);
    expect(loader).toHaveBeenCalledTimes(1);
    input.vm.$emit('update:search', 'new');
    expect(loader.mock.calls[0][0].signal.aborted).toBe(true);
    finish();
    await nextTick();
    expect(input.props('items')).toEqual([]);
    await vi.advanceTimersByTimeAsync(300);
    expect(loader).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'new' }));
    expect(input.props('items')).toEqual([{ title: 'latest' }]);
    input.vm.$emit('update:search', 'pending');
    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(500);
    expect(loader).toHaveBeenCalledTimes(2);
  });
  it('caches successful empty queries and aborts active reload on unmount', async () => {
    const loader = vi
      .fn()
      .mockResolvedValueOnce({ items: [] })
      .mockImplementationOnce(() => new Promise(() => {}));
    const { wrapper } = mountWithApp(RemoteAutocomplete, { props: { loader } });
    const input = wrapper.getComponent({ name: 'VAutocomplete' });
    input.vm.$emit('update:focused', true);
    await flushPromises();
    input.vm.$emit('update:focused', true);
    expect(loader).toHaveBeenCalledTimes(1);
    void wrapper.vm.reload();
    wrapper.unmount();
    expect(loader.mock.calls[1][0].signal.aborted).toBe(true);
  });
});
describe('AppForm exclusion', () => {
  it.each(['continuous', 'stepper', 'tabs', 'accordion'] as const)(
    'blocks external and overlapping submits in %s',
    async (presentation) => {
      const { wrapper } = mountWithApp(AppForm, { props: { presentation, loading: true } });
      await expect(wrapper.vm.submit()).resolves.toBe(false);
      expect(wrapper.emitted('submit')).toBeUndefined();
      await wrapper.setProps({ loading: false });
      const first = wrapper.vm.submit();
      const second = wrapper.vm.submit();
      expect(await Promise.all([first, second])).toEqual([true, false]);
      expect(wrapper.emitted('submit')).toHaveLength(1);
      wrapper.unmount();
    }
  );
});
