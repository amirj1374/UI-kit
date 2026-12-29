import type { ServerFieldErrors } from './types/componentTypes/DataTableTypes';
export { useFormFields } from './composables/useFormFields';
export { normalizeDigits, isEmptyValue } from './validators/values';
export type { ServerFieldErrors } from './types/componentTypes/DataTableTypes';

/** Only errors for rendered fields belong on inputs. The host supplies any form-level fallback. */
export function routeFieldErrors(fields: ServerFieldErrors, knownFields?: readonly string[]) {
  const entries = Object.entries(fields);
  const visible = knownFields ? entries.filter(([key]) => knownFields.includes(key)) : entries;
  return { fields: Object.fromEntries(visible), needsSummary: !visible.length || visible.length !== entries.length };
}
