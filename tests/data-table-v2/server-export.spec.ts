import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAxiosMock, findActionButton, flushTable, mountDataTable } from './harness';

// Server-side export (`exportUrl`): the backend returns a base64 workbook. A failure used to be
// logged only (and the published library strips console calls), so users saw nothing.
const EXPORT_URL = '/api/items/export';
const exportLabel = 'گزارش کلی';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('CustomDataTableV2 server-side export', () => {
  let anchorClick: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    if (!('createObjectURL' in URL)) Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  const mountWithExport = async (exportResult: Promise<unknown>, uiKit?: { locale: string }) => {
    const axios = createAxiosMock();
    axios.get.mockImplementation((url: string) => (url === EXPORT_URL ? exportResult : Promise.resolve({ data: {} })));
    const mounted = await mountDataTable({
      axios,
      uiKit,
      attachTo: document.body,
      props: { enableExport: true, exportUrl: EXPORT_URL, items: [{ id: 1, name: 'Alpha' }] }
    });
    return { ...mounted, axios };
  };

  it('shows a localized, visible error when the request fails, and clears loading', async () => {
    const request = deferred<unknown>();
    const { wrapper, axios } = await mountWithExport(request.promise);
    const button = findActionButton(wrapper, exportLabel)!;

    await button.trigger('click');
    await flushTable();
    // Existing loading behavior: the button shows its loading state while the request runs.
    expect(findActionButton(wrapper, exportLabel)!.classes()).toContain('v-btn--loading');
    expect(axios.get).toHaveBeenCalledWith(EXPORT_URL, expect.anything());

    request.reject(Object.assign(new Error('Request failed with status code 500'), { response: { status: 500 } }));
    await flushTable();

    const alert = wrapper.find('[role="alert"]');
    expect(alert.exists()).toBe(true);
    expect(alert.text()).toContain('دریافت خروجی ناموفق بود');
    expect(alert.text()).not.toContain('500');
    await vi.waitFor(() => expect(document.body.textContent).toContain('دریافت خروجی ناموفق بود'));
    expect(findActionButton(wrapper, exportLabel)!.classes()).not.toContain('v-btn--loading');
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it('treats a response without a base64 workbook as a failure', async () => {
    const { wrapper } = await mountWithExport(Promise.resolve({ data: { unexpected: true } }));
    await findActionButton(wrapper, exportLabel)!.trigger('click');
    await flushTable();
    expect(wrapper.find('[role="alert"]').text()).toContain('دریافت خروجی ناموفق بود');
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it('uses the host locale for the message', async () => {
    const { wrapper } = await mountWithExport(Promise.reject(new Error('offline')), { locale: 'en-US' });
    await findActionButton(wrapper, 'Full report')!.trigger('click');
    await flushTable();
    expect(wrapper.find('[role="alert"]').text()).toContain('Export failed. Please try again.');
  });

  it('still downloads and shows no error when the export succeeds', async () => {
    const { wrapper } = await mountWithExport(Promise.resolve({ data: 'UEsDBBQAAAAIAA==' }));
    await findActionButton(wrapper, exportLabel)!.trigger('click');
    await flushTable();
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(findActionButton(wrapper, exportLabel)!.classes()).not.toContain('v-btn--loading');
  });
});
