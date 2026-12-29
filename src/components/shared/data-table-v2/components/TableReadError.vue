<script setup lang="ts">
import UiErrorState from '@/components/state/UiErrorState.vue';

defineProps<{ message: string }>();
defineEmits<{ retry: [] }>();
</script>
<template>
  <UiErrorState class="data-table-error" variant="compact" @retry="$emit('retry')">
    <p dir="auto">{{ message }}</p>
  </UiErrorState>
</template>
