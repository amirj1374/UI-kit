/**
 * API Service for making CRUD operations
 *
 * This service provides a simple interface for common API operations.
 * It works with any axios-compatible instance.
 */
import type { AxiosInstance, AxiosResponse } from 'axios';

type Params = Record<string, unknown>;
type ExportBody = string | { data?: string; file?: string; content?: string };

export interface ApiService<TCreate = unknown, TUpdate = TCreate, TResult = unknown> {
  fetch(params?: Params, signal?: AbortSignal): Promise<AxiosResponse<unknown>>;
  create(data: TCreate): Promise<AxiosResponse<TResult>>;
  update(data: TUpdate): Promise<AxiosResponse<TResult>>;
  delete(id: string | number): Promise<AxiosResponse<TResult>>;
  get(id: string | number): Promise<AxiosResponse<TResult>>;
  exportExcel(params?: Params, customUrl?: string): Promise<AxiosResponse<ExportBody>>;
}

/**
 * Creates an API service instance for a given resource
 * @param axiosInst - Axios instance to use (defaults to library's configured instance)
 * @param resource - API resource path (e.g., '/api/users')
 */
export default function apiService<TCreate = unknown, TUpdate = TCreate, TResult = unknown>(
  axiosInst: AxiosInstance,
  resource: string
): ApiService<TCreate, TUpdate, TResult> {
  const baseUrl = resource.startsWith('/') ? resource : `/${resource}`;

  return {
    async fetch(params: Params = {}, signal?: AbortSignal) {
      const response = await axiosInst.get<unknown>(baseUrl, { params, signal });
      return response;
    },

    async create(data: TCreate) {
      const response = await axiosInst.post<TResult>(baseUrl, data);
      return response;
    },

    async update(data: TUpdate) {
      // Sends full payload (including id if needed by backend) in the body
      const response = await axiosInst.put<TResult>(baseUrl, data);
      return response;
    },

    async delete(id: string | number) {
      const response = await axiosInst.delete<TResult>(`${baseUrl}/${id}`);
      return response;
    },

    async get(id: string | number) {
      const response = await axiosInst.get<TResult>(`${baseUrl}/${id}`);
      return response;
    },
    async exportExcel(params: Params = {}, customUrl?: string) {
      const url = customUrl || baseUrl;
      const response = await axiosInst.get<ExportBody>(url, {
        params
      });
      return response;
    }
  };
}
