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

<style scoped src="@/components/navigation/AppNavBreadcrumbs.css"></style>
