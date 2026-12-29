<script setup lang="ts">
import { useLatestRequest } from '@/composables/useLatestRequest';
import type { VAutocomplete } from 'vuetify/components';
type ItemSelector = InstanceType<typeof VAutocomplete>['$props']['itemTitle'];
import { computed, ref, watch } from 'vue';
import { useUiKit } from '../../platform/uiKit';

export interface RemoteAutocompleteResult<T = Record<string, unknown>> {
  items: T[];
  total?: number;
}
export type RemoteAutocompleteLoader<T = Record<string, unknown>> = (context: {
  search: string;
  page: number;
  pageSize: number;
  signal?: AbortSignal;
}) => Promise<T[] | RemoteAutocompleteResult<T>>;

const props = withDefaults(
  defineProps<{
    loader: RemoteAutocompleteLoader<unknown>;
    label?: string;
    itemTitle?: ItemSelector;
    itemValue?: ItemSelector;
    multiple?: boolean;
    clearable?: boolean;
    disabled?: boolean;
    pageSize?: number;
    debounce?: number;
    loadOnFocus?: boolean;
    cache?: boolean;
    noDataText?: string;
    errorText?: string;
  }>(),
  { itemTitle: 'title', itemValue: 'value', pageSize: 20, debounce: 300, loadOnFocus: true, cache: true, clearable: true }
);

const ui = useUiKit();
const resolvedNoDataText = computed(() => props.noDataText ?? ui.t('noData'));
const resolvedErrorText = computed(() => props.errorText ?? ui.t('error'));

const model = defineModel<unknown>();
const items = ref<unknown[]>([]);
const loading = ref(false);
const error = ref(false);
const search = ref('');
const loaded = ref(false);
const reads = useLatestRequest();
let running = false;
async function load(force = false) {
  if (!force && (running || (props.cache && loaded.value && !search.value))) return;
  const request = reads.start();
  if (!request) return;
  running = true;
  loading.value = true;
  error.value = false;
  const query = search.value;
  try {
    const result = await props.loader({ search: query, page: 1, pageSize: props.pageSize, signal: request.signal });
    if (!request.current()) return;
    items.value = Array.isArray(result) ? result : result.items;
    loaded.value = !query;
  } catch {
    if (request.current()) {
      items.value = [];
      loaded.value = false;
      error.value = true;
    }
  } finally {
    if (request.current()) {
      running = false;
      loading.value = false;
      request.finish();
    }
  }
}
function onFocus(focused: boolean) {
  if (focused && props.loadOnFocus) void load();
}
watch(
  search,
  () => {
    running = false;
    loaded.value = false;
    items.value = [];
    error.value = false;
    loading.value = true;
    reads.schedule(() => void load(true), props.debounce);
  },
  { flush: 'sync' }
);
defineExpose({ reload: () => load(true) });
</script>

<template>
  <v-autocomplete
    v-model="model"
    v-model:search="search"
    :items="items"
    :label="label"
    :item-title="itemTitle"
    :item-value="itemValue"
    :multiple="multiple"
    :clearable="clearable"
    :disabled="disabled"
    :loading="loading"
    :no-data-text="error ? resolvedErrorText : resolvedNoDataText"
    @update:focused="onFocus"
  >
    <template v-for="(_, name) in $slots" #[name]="slotData"><slot :name="name" v-bind="slotData || {}" /></template>
  </v-autocomplete>
</template>
