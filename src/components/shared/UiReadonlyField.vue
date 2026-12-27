<script setup lang="ts">
import { computed } from 'vue';
import { mdiContentCopy } from '@mdi/js';
// "svg:" renders the path with any consumer icon set (no consumer alias required).
const copyIcon = `svg:${mdiContentCopy}`;
import { useUiKit } from '../../platform/uiKit';
const props = withDefaults(
  defineProps<{
    label: string;
    secondaryLabel?: string;
    value?: unknown;
    emptyText?: string;
    copyable?: boolean;
    direction?: 'rtl' | 'ltr' | 'auto';
  }>(),
  { emptyText: '—', direction: 'auto' }
);
const ui = useUiKit();
const text = computed(() =>
  props.value === null || props.value === undefined || props.value === ''
    ? props.emptyText
    : typeof props.value === 'boolean'
      ? props.value
        ? ui.t('yes')
        : ui.t('no')
      : String(props.value)
);
async function copy() {
  await navigator.clipboard?.writeText(text.value);
}
</script>
<template>
  <div class="ui-readonly-field">
    <div class="ui-readonly-field__label">
      {{ label }}<small v-if="secondaryLabel">{{ secondaryLabel }}</small>
    </div>
    <div class="ui-readonly-field__value" :dir="direction">
      <slot :value="value" :text="text">{{ text }}</slot
      ><v-btn
        v-if="copyable && text !== emptyText"
        :icon="copyIcon"
        size="x-small"
        variant="text"
        :aria-label="`${ui.t('copy')} ${label}`"
        @click="copy"
      />
    </div>
  </div>
</template>
<style scoped src="@/components/shared/UiReadonlyField.css"></style>
