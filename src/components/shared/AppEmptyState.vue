<script setup lang="ts">
withDefaults(defineProps<{ title: string; description?: string; icon?: string; actionText?: string }>(), { icon: '$info' });
const emit = defineEmits<{ action: [] }>();
</script>
<template>
  <section class="app-empty-state">
    <div class="app-empty-state__icon"><v-icon :icon="icon" size="42" /></div>
    <h3>{{ title }}</h3>
    <p v-if="description">{{ description }}</p>
    <slot
      ><v-btn v-if="actionText" color="primary" @click="emit('action')">{{ actionText }}</v-btn></slot
    >
  </section>
</template>
<style scoped src="@/components/shared/AppEmptyState.css"></style>
