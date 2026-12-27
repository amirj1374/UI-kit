<script setup lang="ts">
defineProps<{ title: string; subtitle?: string; backTo?: string }>();
const emit = defineEmits<{ back: [] }>();
</script>

<template>
  <header class="app-page-header">
    <div class="app-page-header__main">
      <v-btn v-if="backTo || $slots.back" icon="$prev" variant="text" density="comfortable" @click="emit('back')"
        ><slot name="back"
      /></v-btn>
      <div>
        <h1>{{ title }}</h1>
        <p v-if="subtitle">{{ subtitle }}</p>
        <slot name="breadcrumb" />
      </div>
    </div>
    <div v-if="$slots.actions" class="app-page-header__actions"><slot name="actions" /></div>
  </header>
</template>

<style scoped src="@/components/shared/AppPageHeader.css"></style>
