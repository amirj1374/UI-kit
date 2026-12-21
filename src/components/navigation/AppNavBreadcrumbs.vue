<script setup lang="ts">
import { computed } from 'vue';
import { useUiKit } from '../../platform/uiKit';
import type { NavEntry } from '../../navigation/types';

/**
 * Breadcrumbs from navigation metadata (`index.trail(activeId)`).
 * - Ancestors are subtle segments (links when routable, plain text for route-less groups); the current
 *   page is a distinct, non-interactive pill with `aria-current="page"`.
 * - Deep paths collapse the middle segments into a "…" button whose menu lists every hidden ancestor.
 * - Long labels truncate with the full text in `title`; separators follow the reading direction.
 * `currentTitle` appends a deep-route title (e.g. a detail page under a list menu entry).
 */
const props = withDefaults(
  defineProps<{
    trail: NavEntry[];
    currentTitle?: string;
    /** Collapse when more than this many segments (including the current page). */
    maxVisible?: number;
  }>(),
  { currentTitle: undefined, maxVisible: 4 }
);

const ui = useUiKit();

interface Crumb {
  id: string;
  title: string;
  to?: string;
}

const items = computed<Crumb[]>(() => {
  const base: Crumb[] = props.trail.map((entry) => ({ id: entry.id, title: entry.title, to: entry.to }));
  if (props.currentTitle && props.currentTitle !== base.at(-1)?.title) base.push({ id: '__current', title: props.currentTitle });
  return base;
});
const collapsed = computed(() => items.value.length > Math.max(3, props.maxVisible));
const hidden = computed(() => (collapsed.value ? items.value.slice(1, -2) : []));
const visible = computed(() => (collapsed.value ? [items.value[0], ...items.value.slice(-2)] : items.value));
const isCurrent = (crumb: Crumb) => crumb === items.value.at(-1);
</script>

<template>
  <nav v-if="items.length" class="app-nav-breadcrumbs" :aria-label="ui.t('breadcrumb')" :dir="ui.direction.value">
    <ol class="app-nav-breadcrumbs__list">
      <template v-for="(crumb, index) in visible" :key="crumb.id">
        <li v-if="index > 0" class="app-nav-breadcrumbs__separator" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M9.3 5.3 8 6.6l5.4 5.4L8 17.4l1.3 1.3 6.7-6.7z" /></svg>
        </li>
        <li v-if="collapsed && index === 1" class="app-nav-breadcrumbs__item">
          <v-menu location="bottom">
            <template #activator="{ props: menuProps }">
              <button
                v-bind="menuProps"
                type="button"
                class="app-nav-breadcrumbs__segment app-nav-breadcrumbs__more"
                :aria-label="ui.t('showFullPath', { count: hidden.length })"
                data-test="breadcrumb-more"
              >
                …
              </button>
            </template>
            <v-list density="compact" class="app-nav-breadcrumbs__menu" :dir="ui.direction.value">
              <template v-for="ancestor in hidden" :key="ancestor.id">
                <v-list-item v-if="ancestor.to" :to="ancestor.to" :title="ancestor.title" />
                <v-list-item v-else :title="ancestor.title" disabled />
              </template>
            </v-list>
          </v-menu>
        </li>
        <li v-if="collapsed && index === 1" class="app-nav-breadcrumbs__separator" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M9.3 5.3 8 6.6l5.4 5.4L8 17.4l1.3 1.3 6.7-6.7z" /></svg>
        </li>
        <li class="app-nav-breadcrumbs__item" :class="{ 'app-nav-breadcrumbs__item--current': isCurrent(crumb) }">
          <span
            v-if="isCurrent(crumb)"
            class="app-nav-breadcrumbs__segment app-nav-breadcrumbs__current"
            aria-current="page"
            :title="crumb.title"
            >{{ crumb.title }}</span
          >
          <router-link
            v-else-if="crumb.to"
            :to="crumb.to"
            class="app-nav-breadcrumbs__segment app-nav-breadcrumbs__link"
            :title="crumb.title"
            >{{ crumb.title }}</router-link
          >
          <span v-else class="app-nav-breadcrumbs__segment app-nav-breadcrumbs__group" :title="crumb.title">{{ crumb.title }}</span>
        </li>
      </template>
    </ol>
  </nav>
</template>

<style scoped>
.app-nav-breadcrumbs {
  min-width: 0;
  margin-bottom: 14px;
}
.app-nav-breadcrumbs__list {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 2px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.8rem;
  line-height: 1.4;
}
.app-nav-breadcrumbs__item {
  display: flex;
  min-width: 0;
  flex: 0 1 auto;
}
.app-nav-breadcrumbs__item--current {
  flex: 0 1 auto;
}
.app-nav-breadcrumbs__segment {
  display: block;
  max-width: 220px;
  overflow: hidden;
  padding: 3px 8px;
  border-radius: 6px;
  color: rgba(var(--v-theme-on-surface), 0.68);
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-nav-breadcrumbs__link,
.app-nav-breadcrumbs__more {
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
}
.app-nav-breadcrumbs__link:hover,
.app-nav-breadcrumbs__more:hover {
  background: rgba(var(--v-theme-on-surface), 0.06);
  color: rgb(var(--v-theme-primary));
}
.app-nav-breadcrumbs__link:focus-visible,
.app-nav-breadcrumbs__more:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
}
.app-nav-breadcrumbs__group {
  color: rgba(var(--v-theme-on-surface), 0.55);
}
.app-nav-breadcrumbs__current {
  max-width: 360px;
  background: rgba(var(--v-theme-primary), 0.1);
  color: rgb(var(--v-theme-primary));
  font-weight: 600;
}
.app-nav-breadcrumbs__more {
  padding-inline: 10px;
  font-weight: 700;
  letter-spacing: 1px;
}
.app-nav-breadcrumbs__separator {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  color: rgba(var(--v-theme-on-surface), 0.35);
}
.app-nav-breadcrumbs__separator svg {
  width: 16px;
  height: 16px;
}
/* The chevron points in reading direction. */
[dir='rtl'] .app-nav-breadcrumbs__separator svg {
  transform: scaleX(-1);
}
@media (max-width: 600px) {
  .app-nav-breadcrumbs__segment {
    max-width: 120px;
  }
  .app-nav-breadcrumbs__current {
    max-width: 180px;
  }
}
</style>
