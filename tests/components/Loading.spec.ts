import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Loading from '@/components/Loading.vue';
import { useCustomizerStore } from '@/stores/customizer';

const light = vi.hoisted(() => ({ imports: 0, loadAnimation: vi.fn() }));
vi.mock('lottie-web/build/player/lottie_light', () => {
  light.imports++;
  return { default: light };
});

const destroy = vi.fn();
const data = { layers: [] };
const request = vi.fn<typeof fetch>();
const ok = () => Response.json(data);
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal(
    'fetch',
    request.mockReset().mockImplementation(async () => ok())
  );
  light.loadAnimation.mockReturnValue({ destroy });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function setup(props: Record<string, unknown> = {}) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const store = useCustomizerStore();
  const wrapper = mount(Loading, { props: { label: 'Please wait', ...props }, global: { plugins: [pinia] } });
  return { wrapper, store };
}
describe('Loading', () => {
  it('only loads the default SVG player when the overlay is visible and has a URL', async () => {
    const { wrapper, store } = setup({ animationLink: '' });
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    store.SET_LOADING(true);
    await flushPromises();
    expect(light.imports).toBe(0);
    expect(request).not.toHaveBeenCalled();
    const status = wrapper.get('[role="status"]');
    expect(status.attributes('aria-busy')).toBe('true');
    expect(status.attributes('aria-label')).toBe('Please wait');
    expect(status.get('.loading-label').text()).toBe('Please wait');
    await wrapper.setProps({ animationLink: '/anim.json' });
    await flushPromises();
    expect(light.imports).toBe(1);
    expect(light.loadAnimation).toHaveBeenCalledWith({
      container: wrapper.get('.lottie-animation').element,
      animationData: data,
      renderer: 'svg',
      loop: true,
      autoplay: true
    });
    store.SET_LOADING(false);
    await flushPromises();
    expect(destroy).toHaveBeenCalledTimes(1);
    wrapper.unmount();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('renders the default URL as a still frame for reduced motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { store, wrapper } = setup();
    store.SET_LOADING(true);
    await flushPromises();
    expect(request).toHaveBeenCalledWith('/persian.json', expect.objectContaining({ signal: expect.anything() }));
    expect(light.loadAnimation).toHaveBeenCalledWith(expect.objectContaining({ loop: false, autoplay: false }));
    wrapper.unmount();
  });

  it('supports a custom lazy player and disposes it when changed or unmounted', async () => {
    const custom = vi.fn(() => ({ destroy }));
    const { store, wrapper } = setup({ loadPlayer: async () => ({ loadAnimation: custom }) });
    store.SET_LOADING(true);
    await flushPromises();
    expect(custom).toHaveBeenCalledOnce();
    expect(light.loadAnimation).not.toHaveBeenCalled();
    await wrapper.setProps({ loadPlayer: async () => light });
    await flushPromises();
    expect(destroy).toHaveBeenCalledOnce();
    expect(light.loadAnimation).toHaveBeenCalledOnce();
    wrapper.unmount();
    expect(destroy).toHaveBeenCalledTimes(2);
  });

  it('aborts stale requests and ignores late responses', async () => {
    let finish!: (value: Response) => void;
    request.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        })
    );
    const { store, wrapper } = setup();
    store.SET_LOADING(true);
    await flushPromises();
    await wrapper.setProps({ animationLink: '/new.json' });
    await flushPromises();
    expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    finish(ok());
    await flushPromises();
    expect(light.loadAnimation).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it.each(['chunk', 'http', 'invalid JSON', 'invalid data', 'network', 'renderer'])('keeps the label on %s failure', async (failure) => {
    if (failure === 'http') request.mockResolvedValueOnce(new Response('', { status: 404 }));
    if (failure === 'invalid JSON') request.mockResolvedValueOnce(new Response('{'));
    if (failure === 'invalid data') request.mockResolvedValueOnce(Response.json({}));
    if (failure === 'network') request.mockRejectedValueOnce(new Error('offline'));
    if (failure === 'renderer')
      light.loadAnimation.mockImplementationOnce(() => {
        throw new Error('render');
      });
    const { store, wrapper } = setup(
      failure === 'chunk'
        ? {
            loadPlayer: async () => {
              throw new Error('chunk');
            }
          }
        : {}
    );
    store.SET_LOADING(true);
    await flushPromises();
    expect(wrapper.get('[role="status"]').text()).toContain('Please wait');
    if (failure !== 'renderer') expect(light.loadAnimation).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});
