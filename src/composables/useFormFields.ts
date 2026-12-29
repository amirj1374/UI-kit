import { computed, shallowRef, watch, type Ref } from 'vue';
import type { ServerFieldErrors } from '../types/componentTypes/DataTableTypes';

/** Each setter replaces the model, preserving identifiers and sibling values. */
export function useFormFields<T extends object>(model: Ref<T>, serverErrors?: () => ServerFieldErrors | undefined) {
  const errors = shallowRef<ServerFieldErrors>({});
  if (serverErrors)
    watch(
      serverErrors,
      (fields) => {
        errors.value = { ...fields };
      },
      { immediate: true }
    );
  function field<K extends keyof T & string>(key: K) {
    return computed<T[K]>({
      get: () => model.value[key],
      set: (value) => {
        if (Object.hasOwn(errors.value, key)) {
          const remaining = { ...errors.value };
          delete remaining[key];
          errors.value = remaining;
        }
        model.value = { ...model.value, [key]: value };
      }
    });
  }
  return { field, errors };
}
