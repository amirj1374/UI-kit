import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinia } from 'pinia';
import { mount } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import { nextTick } from 'vue';
import CustomDataTableV2 from '@/components/shared/data-table-v2/CustomDataTableV2.vue';
import { createAxiosMock, createTableHeaders } from './harness';

describe('CustomDataTableV2 without vue-router (optional peer)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('mounts and renders without a router and without an injection warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const wrapper = mount(CustomDataTableV2, {
      props: {
        apiResource: '/api/items',
        headers: createTableHeaders(),
        items: [{ id: 1, name: 'Alpha', status: 'ACTIVE' }],
        height: 360,
        autoFetch: false,
        axiosInstance: createAxiosMock()
      },
      global: { plugins: [createPinia(), createVuetify()] }
    });
    await nextTick();

    expect(wrapper.text()).toContain('Alpha');
    const routerWarnings = warn.mock.calls.filter((call) => String(call[0]).includes('injection') && String(call[0]).includes('router'));
    expect(routerWarnings).toEqual([]);
    wrapper.unmount();
  });
});
