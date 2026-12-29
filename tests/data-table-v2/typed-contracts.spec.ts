import { JwtInitializer } from '@/utils/appInitializer/JwtInitializer';
import { it, expect } from 'vitest';
import { createAxiosMock } from './harness';
import apiService from '@/services/apiService';
import { useTableActions } from '@/composables/useTableActions';
interface Row {
  id: number;
  title: string;
}
const row: Row = { id: 0, title: 'Original' };
it('keeps form edits separate and clears both dialog targets', () => {
  const actions = useTableActions<Row>();
  actions.openDialog(row);
  actions.formModel.value.title = 'Changed';
  expect(row.title).toBe('Original');
  actions.openDeleteDialog(row);
  expect(actions.itemToDelete.value?.id).toBe(0);
  actions.resetDialogs();
  expect(actions.itemToDelete.value).toBeNull();
  expect(actions.formModel.value).toEqual({});
  expect(actions.dialog.value).toBe(false);
  expect(actions.deleteDialog.value).toBe(false);
});
it('preserves request shapes, cancellation and zero IDs', async () => {
  const client = createAxiosMock();
  const api = apiService<Pick<Row, 'title'>, Row, Row>(client, 'items');
  const { signal } = new AbortController();
  await api.fetch({ page: 1 }, signal);
  expect(client.get).toHaveBeenCalledWith('/items', { params: { page: 1 }, signal });
  await api.create({ title: row.title });
  expect(client.post).toHaveBeenCalledWith('/items', { title: row.title });
  await api.update(row);
  expect(client.put).toHaveBeenCalledWith('/items', row);
  client.get.mockResolvedValueOnce({ data: row });
  expect((await api.get(0)).data.title).toBe(row.title);
  expect(client.get).toHaveBeenCalledWith('/items/0');
  await api.delete(0);
  expect(client.delete).toHaveBeenCalledWith('/items/0');
});

it('passes the user to both JWT callbacks and treats a 401 as anonymous', async () => {
  const users: Row[] = [];
  let ready = 0;
  const options = {
    mode: 'jwt' as const,
    setUser: (user: Row) => users.push(user),
    setUserInStorage: (user: Row) => users.push(user),
    onSuccess: () => ready++
  };
  await new JwtInitializer({ ...options, getUserInfo: async () => ({ data: row }) }).initialize();
  await new JwtInitializer<Row>({ ...options, getUserInfo: () => Promise.reject({ response: { status: 401 } }) }).initialize();
  expect(users).toEqual([row, row]);
  expect(ready).toBe(2);
});
