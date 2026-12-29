import axiosClient from 'axios';
import { createPinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createMemoryHistory, createRouter, type RouteRecordRaw, type Router } from 'vue-router';
import { createVuetify } from 'vuetify';
import { nextTick, type VNodeChild } from 'vue';
import { vi } from 'vitest';
import CustomDataTableV2 from '@/components/shared/data-table-v2/CustomDataTableV2.vue';
import type { Header, TableItem } from '@/types/componentTypes/DataTableTypes';
import { tableClientKey, tableReadMessageKey, type TableReadMessage } from '@/services/axiosInstance';
import { UiKitPlugin } from '@/platform/uiKit';
import type { UiKitConfig } from '@/platform/types';

export type AxiosMock = ReturnType<typeof createAxiosMock>;

export const createTableHeaders = (): Header[] => [
  { title: 'Name', key: 'name' },
  { title: 'Status', key: 'status' }
];

export const createPaginatedResponse = (
  content: TableItem[] = [],
  page = 0,
  size = 10,
  totalElements = content.length,
  totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size)
) => ({ data: { content, page: { number: page, size, totalElements, totalPages } } });

export function createAxiosMock(response = createPaginatedResponse()) {
  return Object.assign(
    axiosClient.create({
      adapter: async () => {
        throw new Error('Unmocked HTTP request');
      }
    }),
    {
      get: vi.fn().mockResolvedValue(response),
      post: vi.fn().mockResolvedValue({ data: undefined }),
      put: vi.fn().mockResolvedValue({ data: undefined }),
      delete: vi.fn().mockResolvedValue({ data: undefined })
    }
  );
}

export function createTableRouter(routes: RouteRecordRaw[] = []): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }, ...routes]
  });
}

export type FilterSlot = Parameters<NonNullable<InstanceType<typeof CustomDataTableV2>['$slots']['inline-filter-actions']>>[0];
export interface MountDataTableOptions {
  props?: Record<string, unknown>;
  slots?: { 'inline-filter-actions'?: (props: FilterSlot) => VNodeChild };
  routes?: RouteRecordRaw[];
  axios?: AxiosMock;
  appClient?: AxiosMock;
  readMessage?: TableReadMessage;
  attachTo?: Element | string;
  /** Optional UI Kit configuration (e.g. `{ locale: 'en-US' }`); omitted = default fa-IR context. */
  uiKit?: UiKitConfig;
}

export async function mountDataTable(options: MountDataTableOptions = {}): Promise<{
  wrapper: VueWrapper<InstanceType<typeof CustomDataTableV2>>;
  router: Router;
  axios: AxiosMock;
}> {
  const axios = options.axios ?? createAxiosMock();
  const router = createTableRouter(options.routes);
  const vuetify = createVuetify();
  await router.push('/');
  await router.isReady();

  const wrapper = mount(CustomDataTableV2, {
    attachTo: options.attachTo,
    props: {
      apiResource: '/api/items',
      headers: createTableHeaders(),
      items: [],
      height: 360,
      autoFetch: false,
      axiosInstance: axios,
      ...options.props
    },
    slots: options.slots,
    global: {
      provide: {
        ...(options.appClient ? { [tableClientKey]: options.appClient } : {}),
        ...(options.readMessage ? { [tableReadMessageKey]: options.readMessage } : {})
      },
      plugins: options.uiKit ? [createPinia(), router, vuetify, [UiKitPlugin, options.uiKit]] : [createPinia(), router, vuetify]
    }
  });
  await nextTick();
  return { wrapper, router, axios };
}

export async function flushTable(): Promise<void> {
  // Vuetify validates each field asynchronously before AppForm emits submit.
  await flushPromises();
  await nextTick();
}

export function findTableRows(wrapper: VueWrapper) {
  return wrapper.findAll('tbody tr');
}

export function findActionButton(wrapper: VueWrapper, label: string) {
  return wrapper.findAll('button').find((button) => button.text().includes(label));
}

export function installBrowserMocks() {
  const createObjectURL = vi.fn(() => 'blob:table-test');
  const revokeObjectURL = vi.fn();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  return { createObjectURL, revokeObjectURL, writeText };
}
