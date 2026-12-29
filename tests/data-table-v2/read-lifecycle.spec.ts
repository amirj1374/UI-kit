import { describe, expect, it, vi, afterEach } from 'vitest';
import { createAxiosMock, createPaginatedResponse, mountDataTable } from './harness';
type Table = { fetchWithResult(): Promise<{ status: string }>; getItems(): unknown[] };
afterEach(() => vi.useRealTimers());
describe('read lifecycle', () => {
  it('invalidates before debounce and clears timers on unmount', async () => {
    vi.useFakeTimers();
    const axios = createAxiosMock();
    let finish!: () => void;
    axios.get.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve(createPaginatedResponse([{ id: 1 }]));
      })
    );
    const { wrapper } = await mountDataTable({ axios });
    const table = wrapper.vm as unknown as Table;
    const first = table.fetchWithResult();
    const signal = axios.get.mock.calls[0][1].signal;
    await wrapper.setProps({ pageSize: 25 });
    expect(signal.aborted).toBe(true);
    finish();
    await expect(first).resolves.toEqual({ status: 'stale' });
    expect(table.getItems()).toEqual([]);
    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(500);
    expect(axios.get).toHaveBeenCalledTimes(1);
  });
  it('keeps failures distinct from cancellation and isolates mounted tables', async () => {
    const a = await mountDataTable();
    const b = await mountDataTable();
    a.axios.get.mockRejectedValueOnce({ code: 'ERR_CANCELED' });
    b.axios.get.mockRejectedValueOnce(new Error('read failed'));
    await expect((a.wrapper.vm as unknown as Table).fetchWithResult()).resolves.toEqual({ status: 'cancelled' });
    await expect((b.wrapper.vm as unknown as Table).fetchWithResult()).resolves.toMatchObject({ status: 'error' });
    expect(a.axios.get.mock.calls[0][1].signal).not.toBe(b.axios.get.mock.calls[0][1].signal);
    a.wrapper.unmount();
    b.wrapper.unmount();
  });
});
