<script setup lang="ts">
withDefaults(defineProps<{ label: string; color?: string; icon?: string; dot?: boolean }>(), { color: 'primary', dot: true });
</script>
<template>
  <span class="app-status-badge" :style="{ '--status-color': `rgb(var(--v-theme-${color}))` }"
    ><v-icon v-if="icon" :icon="icon" size="15" /><i v-else-if="dot" />{{ label }}</span
  >
</template>
<style scoped src="@/components/shared/AppStatusBadge.css"></style>
