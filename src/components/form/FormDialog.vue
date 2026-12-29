<script setup lang="ts">
import { provide } from 'vue';
import { mdiClose } from '@mdi/js';
import type { TableDialogSize } from '../../types/componentTypes/DataTableTypes';
import { useUiKit } from '../../platform/uiKit';
import { formDialogKey } from './formContext';

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  title: string;
  size?: TableDialogSize;
  fallbackWidth?: number;
  busy?: boolean;
  legacy?: boolean;
  readOnly?: boolean;
  submitLabel?: string;
  reset?: () => void;
  ariaLabel?: string;
  contentClass?: string;
}>();
const widths = { sm: 480, md: 720, lg: 960, xl: 1200, full: undefined };
const ui = useUiKit();
function cancel() {
  if (!props.busy) open.value = false;
}
provide(
  formDialogKey,
  props.legacy
    ? null
    : {
        get busy() {
          return !!props.busy;
        },
        get readOnly() {
          return !!props.readOnly;
        },
        get label() {
          return props.submitLabel;
        },
        get reset() {
          return props.reset;
        },
        cancel
      }
);
</script>
<template>
  <v-dialog
    v-model="open"
    :fullscreen="size === 'full'"
    :max-width="size ? widths[size] : (fallbackWidth ?? widths.md)"
    :persistent="busy"
    :aria-label="ariaLabel ?? title"
    :content-class="contentClass"
  >
    <v-card class="adaptive-dialog">
      <v-card-title class="d-flex align-center justify-space-between ga-2">
        <span class="text-wrap">{{ title }}</span>
        <v-btn :icon="`svg:${mdiClose}`" variant="text" size="small" :aria-label="ui.t('close')" :disabled="busy" @click="cancel" />
      </v-card-title>
      <v-divider />
      <v-card-text class="pa-5"><slot /></v-card-text>
      <v-card-actions v-if="$slots.actions"><slot name="actions" :cancel="cancel" /></v-card-actions>
    </v-card>
  </v-dialog>
</template>
<style scoped src="@/components/form/FormDialog.css"></style>
