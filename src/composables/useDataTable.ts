import { reportError } from '@/utils/diagnostics';
import { ref, watch } from 'vue';
import getAxiosInstance from '@/services/axiosInstance';
import { useDebounceFn } from '@vueuse/core';
import type { Ref } from 'vue';

export interface DataTableOptions {
  apiResource: string;
  queryParams?: Record<string, unknown>;
  pageSize?: number;
  autoFetch?: boolean;
}

interface PageResult<T> {
  data: T[];
  meta?: { current_page: number; per_page: number; total: number; last_page: number };
}
export interface PaginationState {
  currentPage: number;
  itemsPerPage: number;
  totalItems: number;
  totalPages: number;
}

/** Standalone page/per_page and meta transport. CustomDataTable manages its own data. */
export function useDataTable<T = Record<string, unknown>>(options: DataTableOptions) {
  const items = ref<T[]>([]) as Ref<T[]>;
  const loading = ref(false);
  const error = ref<string | null>(null);
  const hasMore = ref(true);
  const isLoadingMore = ref(false);

  const pagination = ref<PaginationState>({
    currentPage: 1,
    itemsPerPage: options.pageSize || 10,
    totalItems: 0,
    totalPages: 1
  });

  const fetchData = async (params: Record<string, unknown> = {}) => {
    if (loading.value) return;

    loading.value = true;
    error.value = null;

    try {
      const axiosInstance = getAxiosInstance();
      const response = await axiosInstance.get<PageResult<T>>(options.apiResource, {
        params: {
          page: pagination.value.currentPage,
          per_page: pagination.value.itemsPerPage,
          ...options.queryParams,
          ...params
        }
      });

      const { data, meta } = response.data;

      if (meta) {
        items.value = data;
        pagination.value = {
          currentPage: meta.current_page || 1,
          itemsPerPage: meta.per_page || options.pageSize || 10,
          totalItems: meta.total || 0,
          totalPages: meta.last_page || 1
        };
        hasMore.value = meta.current_page < meta.last_page;
      } else {
        items.value = data;
        hasMore.value = false;
      }

      return data;
    } catch (err: unknown) {
      const response = err && typeof err === 'object' && 'response' in err ? err.response : undefined;
      const data = response && typeof response === 'object' && 'data' in response ? response.data : undefined;
      error.value =
        data && typeof data === 'object' && 'message' in data && typeof data.message === 'string' && data.message
          ? data.message
          : 'Failed to fetch data';
      reportError('Error fetching data:', err);
      throw err;
    } finally {
      loading.value = false;
      isLoadingMore.value = false;
    }
  };

  const debouncedFetchData = useDebounceFn(fetchData, 300);

  const loadMore = async () => {
    if (loading.value || !hasMore.value) return;

    isLoadingMore.value = true;
    pagination.value.currentPage += 1;

    try {
      const axiosInstance = getAxiosInstance();
      const response = await axiosInstance.get<PageResult<T>>(options.apiResource, {
        params: {
          page: pagination.value.currentPage,
          per_page: pagination.value.itemsPerPage,
          ...options.queryParams
        }
      });

      const { data, meta } = response.data;

      if (meta) {
        items.value = [...items.value, ...data];
        hasMore.value = meta.current_page < meta.last_page;
      } else {
        items.value = [...items.value, ...data];
        hasMore.value = false;
      }
    } catch (err) {
      reportError('Error loading more data:', err);
      pagination.value.currentPage -= 1;
      throw err;
    } finally {
      isLoadingMore.value = false;
    }
  };

  const setPage = (page: number) => {
    if (page < 1 || page > pagination.value.totalPages) return;
    pagination.value.currentPage = page;
    fetchData();
  };

  const setItemsPerPage = (size: number) => {
    pagination.value.itemsPerPage = size;
    pagination.value.currentPage = 1;
    fetchData();
  };

  // Watch for changes in query params
  watch(
    () => options.queryParams,
    (newParams) => {
      if (options.autoFetch !== false) {
        debouncedFetchData(newParams);
      }
    },
    { deep: true }
  );

  // Initial fetch
  if (options.autoFetch !== false) {
    fetchData();
  }

  return {
    items,
    loading,
    error,
    hasMore,
    isLoadingMore,
    pagination,
    fetchData,
    loadMore,
    setPage,
    setItemsPerPage
  };
}
