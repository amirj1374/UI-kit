<script setup lang="ts">
import { computed } from 'vue';
import { useUiKit } from '../../platform/uiKit';
import type { NavEntry } from '../../navigation/types';

/**
 * Breadcrumbs from navigation metadata (`index.trail(activeId)`). Ancestors with a route are links;
 * groups without a route are plain text; the last item is the current page (`aria-current`).
 * Separators follow the reading direction. Pass `currentTitle` for deep routes that are not menu
 * entries themselves (e.g. a detail page under a list) — it is appended as the current page.
 */
const props = defineProps<{
  trail: NavEntry[];
  currentTitle?: string;
}>();

const ui = useUiKit();

const items = computed(() => {
  const base = props.trail.map((entry) => ({ id: entry.id, title: entry.title, to: entry.to }));
  if (props.currentTitle && props.currentTitle !== base.at(-1)?.title)
    base.push({ id: '__current', title: props.currentTitle, to: undefined });
  return base;
});
const separator = computed(() => (ui.direction.value === 'rtl' ? '‹' : '›'));
</script>

<template>
  <nav v-if="items.length" class="app-nav-breadcrumbs" :aria-label="ui.t('breadcrumb')" :dir="ui.direction.value">
    <ol class="app-nav-breadcrumbs__list">
      <li v-for="(item, index) in items" :key="item.id" class="app-nav-breadcrumbs__item">
        <span v-if="index > 0" class="app-nav-breadcrumbs__separator" aria-hidden="true">{{ separator }}</span>
        <span v-if="index === items.length - 1" class="app-nav-breadcrumbs__current" aria-current="page">{{ item.title }}</span>
        <router-link v-else-if="item.to" :to="item.to" class="app-nav-breadcrumbs__link">{{ item.title }}</router-link>
        <span v-else class="app-nav-breadcrumbs__group">{{ item.title }}</span>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.app-nav-breadcrumbs__list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
  font-size: 0.82rem;
}
.app-nav-breadcrumbs__item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.app-nav-breadcrumbs__separator {
  opacity: 0.5;
}
.app-nav-breadcrumbs__link {
  color: rgb(var(--v-theme-primary));
  text-decoration: none;
}
.app-nav-breadcrumbs__link:hover,
.app-nav-breadcrumbs__link:focus-visible {
  text-decoration: underline;
}
.app-nav-breadcrumbs__group {
  opacity: 0.75;
}
.app-nav-breadcrumbs__current {
  font-weight: 600;
}
</style>
