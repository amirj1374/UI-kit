<template>
  <div class="shamsi-date-picker" :data-variant="resolvedVariant" :data-density="resolvedDensity">
    <v-text-field
      :id="inputId"
      :label="resolvedLabel"
      :model-value="selectedDate"
      :disabled="disabled"
      :clearable="clearable"
      :density="resolvedDensity"
      :variant="resolvedVariant"
      :append-inner-icon="calendarIcon"
      :placeholder="undefined"
      readonly
      hide-details="auto"
      :rules="rules"
      :error-messages="errorMessages"
      :validation-value="modelValue"
      @click:append-inner="openPicker"
      @click:clear="clearDate"
    />
    <Vue3PersianDatetimePicker
      ref="pickerRef"
      v-model="selectedDate"
      :type="type"
      :format="internalFormat"
      :display-format="internalDisplayFormat"
      :editable="false"
      :disabled="disabled"
      :clearable="clearable"
      :disable="disabledDates"
      :min="minDate"
      :max="maxDate"
      :custom-input="`#${inputId}`"
      :range="isRangeMode"
      :color="color"
      @change="onDateChange"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { mdiCalendarMonth } from '@mdi/js';
import { useUiKit } from '../../platform/uiKit';

type OutputFormat = 'iso' | 'date-only';
type PickerType = 'date' | 'datetime' | 'time' | 'year' | 'month';
type FieldVariant = 'outlined' | 'filled' | 'solo' | 'plain' | 'underlined';
type FieldDensity = 'compact' | 'default' | 'comfortable';

interface Props {
  modelValue?: string | [string, string] | null;
  label?: string;
  placeholder?: string;
  color?: string;
  disabled?: boolean;
  clearable?: boolean;
  minDate?: string;
  maxDate?: string;
  mode?: 'single' | 'range';
  type?: PickerType;
  outputFormat?: OutputFormat;
  format?: string;
  displayFormat?: string;
  disabledDates?: (date: string) => boolean;
  /** Overrides the active Customizer field variant for this picker only. */
  variant?: FieldVariant;
  /** Overrides the active Customizer field density for this picker only. */
  density?: FieldDensity;
  /**
   * Vuetify validation rules. They receive the component's `modelValue` (ISO
   * value), not the formatted display text, and register with the parent `<v-form>`.
   */
  rules?: ReadonlyArray<((value: unknown) => true | string) | ((value: unknown) => PromiseLike<true | string>)>;
  /** Externally supplied errors (e.g. from the server); shown like rule errors. */
  errorMessages?: string | readonly string[];
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  label: undefined,
  placeholder: undefined,
  color: 'primary',
  disabled: false,
  clearable: true,
  mode: 'single',
  type: 'date',
  outputFormat: 'iso'
});

const emit = defineEmits<{
  'update:modelValue': [value: string | [string, string] | null];
}>();

const inputId = `shamsi-date-picker-${useId()}`;
const ui = useUiKit();
const resolvedLabel = computed(() => props.label ?? ui.t('date'));
const pickerRef = ref<{ focus?: () => void } | null>(null);
const calendarIcon = mdiCalendarMonth;

// فرمت داخلی برای اینکه Picker بفهمد ورودی شامل چه بخش‌هایی است
const internalFormat = computed(() => {
  if (props.format) return props.format;
  if (props.type === 'datetime') return 'YYYY-MM-DD HH:mm:ss';
  if (props.type === 'time') return 'HH:mm:ss';
  return 'YYYY-MM-DD';
});

// فرمت نمایش در اینپوت به صورت شمسی
const internalDisplayFormat = computed(() => {
  if (props.displayFormat) return props.displayFormat;
  switch (props.type) {
    case 'datetime':
      return 'jYYYY/jMM/jDD HH:mm';
    case 'time':
      return 'HH:mm';
    case 'year':
      return 'jYYYY';
    case 'month':
      return 'jMMMM jYYYY';
    default:
      return 'jYYYY/jMM/jDD';
  }
});

// تابعی کمکی برای تبدیل ISO به فرمت تخت YYYY-MM-DD HH:mm:ss
const convertIsoToLocalFormat = (isoStr: string): string => {
  if (!isoStr || !isoStr.includes('T')) return isoStr;
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return isoStr;

  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  const s = pad(date.getSeconds());

  if (props.type === 'datetime') return `${y}-${m}-${d} ${h}:${min}:${s}`;
  if (props.type === 'time') return `${h}:${min}:${s}`;
  return `${y}-${m}-${d}`;
};

const selectedDate = computed({
  get: () => {
    if (!props.modelValue) return '';

    // پشتیبانی از نمایش صحیح تاریخ‌های ISO در حالت Range
    if (props.mode === 'range' && Array.isArray(props.modelValue)) {
      return [convertIsoToLocalFormat(props.modelValue[0]), convertIsoToLocalFormat(props.modelValue[1])];
    }

    // پشتیبانی از نمایش صحیح تاریخ ISO در حالت Single
    if (typeof props.modelValue === 'string') {
      return convertIsoToLocalFormat(props.modelValue);
    }

    return props.modelValue;
  },
  set: () => {
    // تغییرات از طریق onDateChange هندل می‌شود
  }
});

const formatOutput = (date: unknown): string => {
  if (!date) return '';

  let dateObj: Date;
  // هندل کردن Moment object که کتابخانه استفاده می‌کند
  if (
    typeof date === 'object' &&
    '_isAMomentObject' in date &&
    date._isAMomentObject &&
    'toDate' in date &&
    typeof date.toDate === 'function'
  ) {
    const result: unknown = date.toDate();
    if (!(result instanceof Date)) return '';
    dateObj = result;
  } else if (typeof date === 'string') dateObj = new Date(date);
  else if (date instanceof Date) dateObj = date;
  else return '';

  if (isNaN(dateObj.getTime())) return '';

  // خروجی Date-Only برای حالت‌های خاص
  if (props.outputFormat === 'date-only' && props.type === 'date') {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // خروجی ISO کامل برای دیتابیس
  return dateObj.toISOString();
};

const onDateChange = (date: unknown) => {
  if (props.mode === 'range') {
    if (Array.isArray(date) && date.length === 2) {
      emit('update:modelValue', [formatOutput(date[0]), formatOutput(date[1])]);
    } else {
      emit('update:modelValue', null);
    }
  } else {
    emit('update:modelValue', date ? formatOutput(date) : '');
  }
};

const isRangeMode = computed(() => props.mode === 'range');

const documentAppearance = ref<{ variant: FieldVariant; density: FieldDensity }>({
  variant: 'outlined',
  density: 'default'
});

const readDocumentAppearance = () => {
  if (typeof document === 'undefined') return;

  const { dataset } = document.documentElement;
  documentAppearance.value = {
    variant: isFieldVariant(dataset.textFieldVariant) ? dataset.textFieldVariant : 'outlined',
    density: isFieldDensity(dataset.uiDensity) ? dataset.uiDensity : 'default'
  };
};

// A host may register the picker asynchronously. Replay one pending icon click.
let pendingOpen = false;
const openPicker = () => {
  if (props.disabled) return;
  pendingOpen = !pickerRef.value;
  pickerRef.value?.focus?.();
};
watch(
  pickerRef,
  (picker) => {
    if (!picker || !pendingOpen) return;
    pendingOpen = false;
    if (!props.disabled) picker.focus?.();
  },
  { flush: 'post' }
);
const clearDate = () => onDateChange(null);

const isFieldVariant = (value?: string): value is FieldVariant =>
  value === 'outlined' || value === 'filled' || value === 'solo' || value === 'plain' || value === 'underlined';

const isFieldDensity = (value?: string): value is FieldDensity => value === 'compact' || value === 'default' || value === 'comfortable';

let appearanceObserver: MutationObserver | undefined;

onMounted(() => {
  readDocumentAppearance();

  // Customizer writes its active appearance to <html>. Observing that single
  // source keeps third-party picker markup in sync without app-specific glue.
  appearanceObserver = new MutationObserver(readDocumentAppearance);
  appearanceObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-text-field-variant', 'data-ui-density']
  });
});

onBeforeUnmount(() => appearanceObserver?.disconnect());

const resolvedVariant = computed(() => props.variant ?? documentAppearance.value.variant);
const resolvedDensity = computed(() => props.density ?? documentAppearance.value.density);
</script>

<style scoped src="@/components/shared/ShamsiDatePicker.css"></style>
