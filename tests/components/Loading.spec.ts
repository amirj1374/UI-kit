import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';

// vue3-lottie (and the full lottie-web runtime behind it) must only be imported
// when an animation is actually shown. The factory counts module evaluations.
const lottieModule = vi.hoisted(() => ({ loads: 0 }));
vi.mock('vue3-lottie', () => {
  lottieModule.loads += 1;
  return {
    Vue3Lottie: {
      name: 'Vue3Lottie',
      props: ['animationLink', 'loop', 'autoplay'],
      template: '<div data-test="lottie" :data-loop="String(loop)" :data-autoplay="String(autoplay)" />'
    }
  };
});

import Loading from '@/components/Loading.vue';
import { useCustomizerStore } from '@/stores/customizer';

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  })) as unknown as typeof window.matchMedia;
}

function setup(props: Record<string, unknown> = { label: 'Loading account', animationLink: '' }) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const store = useCustomizerStore();
  const wrapper = mount(Loading, { props, global: { plugins: [pinia] } });
  return { wrapper, store };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Loading', () => {
  it('is hidden when the global loading state is false', () => {
    const { wrapper } = setup();
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });

  it('exposes accessible busy state without requiring the animation asset', async () => {
    const { wrapper, store } = setup();
    store.SET_LOADING(true);
    await flushPromises();
    const status = wrapper.get('[role="status"]');
    expect(status.attributes('aria-busy')).toBe('true');
    expect(status.attributes('aria-label')).toBe('Loading account');
    expect(status.get('.loading-label').text()).toBe('Loading account');
    expect(wrapper.find('[data-test="lottie"]').exists()).toBe(false);
  });

  it('does not import the animation runtime until an animation is shown', async () => {
    setReducedMotion(false);
    vi.resetModules();
    lottieModule.loads = 0;
    const { default: FreshLoading } = await import('@/components/Loading.vue');
    const { useCustomizerStore: freshStore } = await import('@/stores/customizer');
    const pinia = createPinia();
    setActivePinia(pinia);
    const wrapper = mount(FreshLoading, { props: { animationLink: '/anim.json' }, global: { plugins: [pinia] } });
    await flushPromises();
    expect(lottieModule.loads).toBe(0);

    freshStore().SET_LOADING(true);
    await flushPromises();
    await flushPromises();
    expect(lottieModule.loads).toBe(1);
    const lottie = wrapper.get('[data-test="lottie"]');
    expect(lottie.attributes('data-autoplay')).toBe('true');
    expect(lottie.attributes('data-loop')).toBe('true');
  });

  it('respects reduced motion: no autoplay and no loop', async () => {
    setReducedMotion(true);
    const { wrapper, store } = setup({ animationLink: '/anim.json' });
    store.SET_LOADING(true);
    await flushPromises();
    await flushPromises();
    const lottie = wrapper.get('[data-test="lottie"]');
    expect(lottie.attributes('data-autoplay')).toBe('false');
    expect(lottie.attributes('data-loop')).toBe('false');
  });

  it('keeps showing the accessible label when the animation chunk fails to load', async () => {
    vi.resetModules();
    vi.doMock('vue3-lottie', () => {
      throw new Error('chunk failed to load');
    });
    const { default: FreshLoading } = await import('@/components/Loading.vue');
    const { useCustomizerStore: freshStore } = await import('@/stores/customizer');
    const pinia = createPinia();
    setActivePinia(pinia);
    const wrapper = mount(FreshLoading, { props: { label: 'Please wait', animationLink: '/anim.json' }, global: { plugins: [pinia] } });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    freshStore().SET_LOADING(true);
    await flushPromises();
    await flushPromises();
    expect(wrapper.get('[role="status"]').text()).toContain('Please wait');
    expect(wrapper.find('[data-test="lottie"]').exists()).toBe(false);
  });
});
