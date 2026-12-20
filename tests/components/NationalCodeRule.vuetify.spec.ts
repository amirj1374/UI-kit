import { defineComponent, h, ref } from 'vue';
import { describe, expect, it } from 'vitest';
import { VTextField } from 'vuetify/components';
import { createNationalCodeRule, nationalCodeRule } from '@/validators/nationalCodeRule';
import { mountWithApp } from '../utils/mount';

// Integration with a real Vuetify field: proves the rule's result format is the
// one Vuetify expects (true = valid, string = error message).
type Rule = (value: unknown) => true | string | false;

const mountField = (initial: string, rules: Rule[]) => {
  const model = ref(initial);
  const Host = defineComponent({
    setup: () => () =>
      h(VTextField, {
        modelValue: model.value,
        'onUpdate:modelValue': (value: string) => (model.value = value),
        rules
      })
  });
  return mountWithApp(Host).wrapper;
};

const validate = async (wrapper: ReturnType<typeof mountField>) =>
  (wrapper.findComponent(VTextField).vm as unknown as { validate: () => Promise<string[]> }).validate();

describe('createNationalCodeRule in a Vuetify field', () => {
  it('reports no error for a valid code', async () => {
    expect(await validate(mountField('0013542419', [createNationalCodeRule('Real')]))).toEqual([]);
  });

  it('reports the message for an invalid code', async () => {
    expect(await validate(mountField('0013542418', [createNationalCodeRule('Real')]))).toEqual(['کد ملی نامعتبر است']);
  });

  it('documents why the legacy rule is deprecated: Vuetify rejects a valid code', async () => {
    const legacy: Rule = (value) => nationalCodeRule(String(value), 'Real');
    const errors = await validate(mountField('0013542419', [legacy]));
    expect(errors.length).toBe(1);
  });
});
