<script setup lang="ts">
import { computed } from 'vue';
import { IconCopy } from '@tabler/icons-vue';
import { useUiKit } from '@/platform/uiKit';
import type { Header } from '../types';

const props = defineProps<{
  value: unknown;
  title: string;
  width?: number | string;
  header?: Header;
  truncate: boolean;
  limit: number;
}>();
const emit = defineEmits<{ preview: [value: unknown] }>();
const ui = useUiKit();
const text = computed(() => String(props.value ?? ''));
const copy = computed(() => props.header?.showCopyButton === true);
const clipped = computed(() => !!props.header && (props.header.truncate ?? props.truncate) && text.value.length > props.limit);
const label = computed(() => (clipped.value ? text.value.substring(0, props.limit) + '...' : props.value));
const tooltip = computed(() => {
  const width = typeof props.width === 'number' ? props.width : Number.parseFloat(props.width ?? '') || 88;
  const available = Math.max(width - 32, 1);
  // A UTF-16 length is an upper bound on the number of characters.
  if (text.value.length * 8.5 <= available) return false;
  return Array.from(text.value).length * 8.5 > available;
});
const classes = computed(() =>
  clipped.value
    ? 'truncated-text data-table-preview-link'
    : copy.value
      ? 'data-table-preview-text data-table-preview-clickable'
      : 'data-table-preview-text'
);
function preview() {
  if (clipped.value || copy.value) emit('preview', props.value);
}
</script>
<template>
  <div class="d-flex align-center ga-1">
    <v-tooltip v-if="tooltip" :text="text" content-class="data-table-cell-tooltip">
      <template #activator="{ props: activator }">
        <span v-bind="activator" :class="classes" @click.stop="preview">{{ label }}</span>
      </template>
    </v-tooltip>
    <span v-else :class="classes" @click.stop="preview">{{ label }}</span>
    <v-btn
      v-if="copy"
      icon
      size="x-small"
      variant="text"
      color="primary"
      @click.stop="preview"
      class="data-table-copy-button"
      :aria-label="ui.t('copyField', { field: title })"
      ><IconCopy :size="16"
    /></v-btn>
  </div>
</template>
