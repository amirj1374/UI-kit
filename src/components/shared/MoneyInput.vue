<script setup lang="ts">
import { computed, ref, type PropType } from 'vue';

const props = defineProps({
  modelValue: {
    type: Number,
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
  }
});

const emit = defineEmits(['update:modelValue']);

// Memoization for better performance
const lastProcessedValue = ref<string | number | null | undefined>(null);
const lastFormattedValue = ref<string>('');

const displayValue = computed({
  get() {
    // Format with commas for display. Numeric zero is a real amount and is
    // shown as "0"; only null/undefined render as an empty field.
    const val = props.modelValue;
    if (val === undefined || val === null) return '';
    return val.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  },
  set(val: string | null | undefined) {
    // Remove all non-digit characters and emit as number; an empty field
    // emits `emptyValue` (0 by default, null in opt-in nullable mode).
    const safeVal = (val ?? '').replace(/[^\d]/g, '');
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
    v-model="displayValue"
    :label="props.label"
    :placeholder="props.placeholder"
    :disabled="props.disabled"
    :readonly="props.readonly"
    :clearable="props.clearable"
    :variant="props.variant as any"
    :error-messages="props.errorMessages as string[]"
    :suffix="props.suffix"
    :prefix="props.prefix"
    inputmode="numeric"
    pattern="[0-9]*"
    type="text"
    @keypress="onKeyPress"
  >
    <template v-for="(slot) in $slots" #[slot]="scope">
      <slot :name="slot" v-bind="scope || {}" />
    </template>
  </v-text-field>
</template>