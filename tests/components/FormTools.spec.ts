import { ref, nextTick } from 'vue';
import { expect, it } from 'vitest';
import { routeFieldErrors, useFormFields, normalizeDigits, isEmptyValue } from '@/form-tools';
import type { ServerFieldErrors } from '@/form-tools';

it('replaces the model without dropping the key, mutating the parent or clearing sibling errors', async () => {
  const initial = { id: 0, name: 'a', code: '001' };
  const model = ref(initial);
  const incoming = ref<ServerFieldErrors>({ name: ['required'], code: ['invalid'] });
  const { field, errors } = useFormFields(model, () => incoming.value);
  const name = field('name');
  name.value = 'b';
  expect(model.value).toEqual({ id: 0, name: 'b', code: '001' });
  expect(initial.name).toBe('a');
  expect(errors.value).toEqual({ code: ['invalid'] });
  expect(incoming.value.name).toEqual(['required']);
  incoming.value = { name: ['duplicate'] };
  await nextTick();
  expect(errors.value).toEqual({ name: ['duplicate'] });
  model.value = { id: 2, name: 'next', code: '002' };
  expect(name.value).toBe('next');
});
it('works without server errors and preserves falsy values', () => {
  const model = ref({ enabled: true, count: 1 });
  const { field, errors } = useFormFields(model);
  field('enabled').value = false;
  field('count').value = 0;
  expect(model.value).toEqual({ enabled: false, count: 0 });
  expect(errors.value).toEqual({});
});

it('preserves meaningful falsy values and normalizes both digit systems', () => {
  expect(normalizeDigits('۱۲٣-0')).toBe('123-0');
  expect([null, undefined, ' ', []].every(isEmptyValue)).toBe(true);
  expect([0, false, [0], '0'].some(isEmptyValue)).toBe(false);
});

it('routes mixed validation errors without exposing unknown field names', () => {
  const errors = { name: ['required'], detail: ['internal'] };
  expect(routeFieldErrors(errors, ['name'])).toEqual({ fields: { name: ['required'] }, needsSummary: true });
  expect(routeFieldErrors(errors)).toEqual({ fields: errors, needsSummary: false });
  expect(routeFieldErrors({}, [])).toEqual({ fields: {}, needsSummary: true });
});
