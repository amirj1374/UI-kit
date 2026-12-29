<script setup lang="ts">
import type { VTextField } from 'vuetify/components';
type Variant = InstanceType<typeof VTextField>['$props']['variant'];
import { computed, nextTick, ref, type PropType } from 'vue';

/** A Vuetify validation rule that receives the numeric amount (null when empty). */
type MoneyRule = string | boolean | ((value: number | null) => string | boolean | PromiseLike<string | boolean>);
type DisplayRule = string | boolean | ((value: string) => string | boolean) | ((value: string) => PromiseLike<string | boolean>);

const props = defineProps({
  modelValue: {
    // `null` is a supported "no value" (see `emptyValue`); the type now says so (type-only change).
    type: Number as PropType<number | null>,
    required: false,
    // undefined (not 0) so an unset model stays visually empty while an
    // explicit 0 is displayed.
    default: undefined,
    validator: (value) => value === null || value === undefined || typeof value === 'string' || typeof value === 'number'
  },
  label: {
    type: String,
    default: ''
  },
  placeholder: {
    type: String,
    default: ''
  },
  disabled: {
    type: Boolean,
    default: false
  },
  readonly: {
    type: Boolean,
    default: false
  },
  clearable: {
    type: Boolean,
    default: false
  },
  variant: {
    type: String,
    default: 'outlined'
  },
  errorMessages: {
    type: [String, Array],
    default: () => []
  },
  min: {
    type: Number,
    default: undefined
  },
  max: {
    type: Number,
    default: undefined
  },
  suffix: {
    type: String,
    default: ''
  },
  prefix: {
    type: String,
    default: ''
  },
  /**
   * Value emitted when the field is cleared. Defaults to 0 (legacy contract).
   * Pass `null` where "no value" must stay distinguishable from an explicit 0,
   * e.g. filters, so clearing deactivates the filter instead of applying 0.
   */
  emptyValue: {
    type: Number as PropType<number | null>,
    default: 0
  },
  /** Legacy rules receive the formatted display string, as in previous releases. */
  rules: {
    type: Array as PropType<DisplayRule[]>,
    default: () => []
  },
  /**
   * Vuetify-style validation rules evaluated against the NUMERIC amount, not the formatted text:
   * a rule receives `1234567` for "1,234,567" and `null` for an empty field (so a required rule
   * can tell "no value" from an explicit 0). Return `true` or an error message, as in Vuetify.
   */
  numericRules: {
    type: Array as PropType<MoneyRule[]>,
    default: () => []
  }
});

const emit = defineEmits(['update:modelValue']);
const field = ref<{ $el?: HTMLElement } | null>(null);

/** Parses the displayed text back to the amount: separators removed, '' → null. */
function parseDisplay(text: string | null | undefined): number | null {
  const normalized = (text ?? '').replace(/,/g, '').trim();
  if (normalized === '') return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

/** Groups thousands in the integer part only; sign and decimals are kept as-is. */
function formatAmount(value: number | string): string {
  const [integer, fraction] = String(value).split('.');
  const sign = integer.startsWith('-') ? '-' : '';
  const digits = sign ? integer.slice(1) : integer;
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction !== undefined ? `.${fraction}` : '');
}

const numericRules = computed(() =>
  props.numericRules.map((rule) =>
    // The adapter preserves the caller's synchronous or asynchronous rule.
    typeof rule === 'function' ? (((text: string) => rule(parseDisplay(typeof text === 'string' ? text : ''))) as DisplayRule) : rule
  )
);

const displayValue = computed({
  get() {
    // Format with commas for display. Numeric zero is a real amount and is
    // shown as "0"; only null/undefined render as an empty field.
    const val = props.modelValue;
    if (val === undefined || val === null) return '';
    return formatAmount(val);
  },
  set(val: string | null | undefined) {
    // Remove all non-digit characters and emit as number; an empty field
    // emits `emptyValue` (0 by default, null in opt-in nullable mode).
    const safeVal = (val ?? '').replace(/[^\d]/g, '');
    if (safeVal !== '' && !Number.isSafeInteger(Number(safeVal))) {
      // Beyond Number.MAX_SAFE_INTEGER a JavaScript number silently loses digits; refuse the
      // input instead of emitting a different amount, and restore the previous text.
      void nextTick(() => {
        const input = field.value?.$el?.querySelector('input');
        if (input) input.value = displayValue.value;
      });
      return;
    }
    emit('update:modelValue', safeVal === '' ? props.emptyValue : Number(safeVal));
  }
});

function onKeyPress(event: KeyboardEvent) {
  if (!/[0-9]/.test(event.key)) {
    event.preventDefault();
  }
}
</script>

<template>
  <v-text-field
    ref="field"
    v-model="displayValue"
    :rules="[...props.rules, ...numericRules]"
    :label="props.label"
    :placeholder="props.placeholder"
    :disabled="props.disabled"
    :readonly="props.readonly"
    :clearable="props.clearable"
    :variant="props.variant as Variant"
    :error-messages="props.errorMessages as string[]"
    :suffix="props.suffix"
    :prefix="props.prefix"
    inputmode="numeric"
    pattern="[0-9]*"
    type="text"
    @keypress="onKeyPress"
  >
    <template v-for="slot in $slots" #[slot]="scope">
      <slot :name="slot" v-bind="scope || {}" />
    </template>
  </v-text-field>
</template>
