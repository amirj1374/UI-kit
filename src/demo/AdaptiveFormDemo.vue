<script setup lang="ts">
/**
 * Development playground (not exported from the library): a realistic multi-section form built the
 * way consumers build forms with the Adaptive Form System — explicit templates, and every field
 * carries its own `rules` and messages. AppForm only coordinates validation, errors, navigation and
 * layout. Also used by tests/components/AppForm.spec.ts.
 */
import { reactive, ref } from 'vue';
import AppForm from '../components/form/AppForm.vue';
import FormSection from '../components/form/FormSection.vue';
import MoneyInput from '../components/shared/MoneyInput.vue';
import type { FormPresentation } from '../utils/customizerPreferences';

const props = defineProps<{
  presentation?: FormPresentation;
  beforeLeave?: (sectionId: string) => boolean | Promise<boolean>;
}>();

const model = reactive({
  fullName: '',
  nationalCode: '',
  amount: null as number | null,
  installments: null as number | null,
  mobile: '',
  email: '',
  note: ''
});
const submitted = ref<string | null>(null);

// Field-level rules defined by the consumer (Vuetify `rules`, Persian messages).
const required = (message: string) => (value: unknown) => (value !== null && value !== undefined && String(value).trim() !== '') || message;
const rules = {
  fullName: [required('نام و نام خانوادگی الزامی است.')],
  nationalCode: [required('کد ملی الزامی است.'), (value: string) => /^\d{10}$/.test(value) || 'کد ملی باید ۱۰ رقم باشد.'],
  amount: [
    (value: number | null) => value !== null || 'مبلغ درخواستی الزامی است.',
    (value: number | null) => value === null || value >= 1_000_000 || 'حداقل مبلغ ۱٬۰۰۰٬۰۰۰ ریال است.',
    (value: number | null) => value === null || value <= 5_000_000_000 || 'حداکثر مبلغ ۵٬۰۰۰٬۰۰۰٬۰۰۰ ریال است.'
  ],
  installments: [(value: number | null) => value !== null || 'تعداد اقساط را انتخاب کنید.'],
  mobile: [required('شماره همراه الزامی است.'), (value: string) => /^09\d{9}$/.test(value) || 'شماره همراه نامعتبر است.'],
  email: [(value: string) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || 'ایمیل نامعتبر است.']
};

function onSubmit() {
  submitted.value = JSON.stringify(model);
}
</script>

<template>
  <AppForm :presentation="props.presentation" :before-leave="props.beforeLeave" submit-label="ثبت درخواست" @submit="onSubmit">
    <FormSection id="identity" title="اطلاعات هویتی">
      <v-text-field id="field-fullName" v-model="model.fullName" label="نام و نام خانوادگی" :rules="rules.fullName" />
      <v-text-field id="field-nationalCode" v-model="model.nationalCode" label="کد ملی" dir="ltr" :rules="rules.nationalCode" />
    </FormSection>

    <FormSection id="request" title="مبلغ و اقساط">
      <MoneyInput id="field-amount" v-model="model.amount" label="مبلغ درخواستی (ریال)" :empty-value="null" :numeric-rules="rules.amount" />
      <v-select
        id="field-installments"
        v-model="model.installments"
        label="تعداد اقساط"
        :items="[6, 12, 24, 36]"
        :rules="rules.installments"
      />
    </FormSection>

    <FormSection id="contact" title="اطلاعات تماس">
      <v-text-field id="field-mobile" v-model="model.mobile" label="شماره همراه" dir="ltr" :rules="rules.mobile" />
      <v-text-field id="field-email" v-model="model.email" label="ایمیل (اختیاری)" dir="ltr" :rules="rules.email" />
      <v-textarea id="field-note" v-model="model.note" label="توضیحات (اختیاری)" rows="2" />
    </FormSection>
  </AppForm>
  <output v-if="submitted" class="adaptive-form-demo__result" data-test="submitted">{{ submitted }}</output>
</template>
