<script setup lang="ts">
withDefaults(defineProps<{ title: string; description?: string; columns?: number }>(), { columns: 2 });
</script>
<template>
  <section class="app-form-section">
    <header>
      <div>
        <h2>{{ title }}</h2>
        <p v-if="description">{{ description }}</p>
      </div>
      <slot name="actions" />
    </header>
    <div class="app-form-section__fields" :style="{ '--columns': columns }"><slot /></div>
  </section>
</template>
<style scoped src="@/components/shared/AppFormSection.css"></style>
