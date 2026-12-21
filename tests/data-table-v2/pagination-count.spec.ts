import { describe, expect, it } from 'vitest';
import { createAxiosMock, createPaginatedResponse, flushTable, mountDataTable } from './harness';

// Footer record count ("start–end / total"). Found in the browser smoke test:
// with client-provided items the footer showed "1–0 / 0" while rows were visible.
const footer = (text: string) =>
  text
    .match(/(\d+)–(\d+) \/ (\d+)/)
    ?.slice(1)
    .map(Number);

describe('CustomDataTableV2 pagination count', () => {
  const rows = [
    { id: 1, name: 'A', status: 'x' },
    { id: 2, name: 'B', status: 'y' }
  ];

  it('counts client-provided items before any fetch', async () => {
    const { wrapper } = await mountDataTable({ props: { items: rows, showPagination: true } });
    expect(footer(wrapper.text())).toEqual([1, 2, 2]);
  });

  it('follows updates to the items prop', async () => {
    const { wrapper } = await mountDataTable({ props: { items: rows, showPagination: true } });
    await wrapper.setProps({ items: [...rows, { id: 3, name: 'C', status: 'z' }] });
    await flushTable();
    expect(footer(wrapper.text())).toEqual([1, 3, 3]);
  });

  it('shows 0–0 / 0 for an empty table', async () => {
    const { wrapper } = await mountDataTable({ props: { items: [], showPagination: true } });
    expect(footer(wrapper.text())).toEqual([0, 0, 0]);
  });

  it('uses the server total after a fetch', async () => {
    const axios = createAxiosMock(createPaginatedResponse(rows, 0, 10, 57));
    const { wrapper } = await mountDataTable({ axios, props: { showPagination: true } });
    await (wrapper.vm as unknown as { fetchData: () => Promise<void> }).fetchData();
    await flushTable();
    expect(footer(wrapper.text())).toEqual([1, 10, 57]);
  });
});
