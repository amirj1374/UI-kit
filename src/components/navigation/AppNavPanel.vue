<script setup lang="ts">
import { computed, nextTick, reactive, watch } from 'vue';
import { useUiKit } from '../../platform/uiKit';
import type { NavEntry, NavIndex } from '../../navigation/types';

/**
 * Sidebar navigation as an expandable tree. Modules and groups expand in place; the active page's
 * ancestors are always expanded and highlighted, so the current context stays visible. Rows are a
 * flat list (indent capped, guide lines), long labels wrap, one scroll area (the host drawer).
 * Rail mode shows module icons; choosing one emits `expand` so the host widens the drawer.
 */
const props = withDefaults(
  defineProps<{
    index: NavIndex;
    /** Id of the entry matching the current route. */
    activeId?: string | null;
    rail?: boolean;
  }>(),
  { activeId: null, rail: false }
);

const emit = defineEmits<{
  navigate: [entry: NavEntry];
  expand: [];
  /** Deepest visible level (0 = modules only); hosts can size the drawer to the open hierarchy. */
  'depth-change': [depth: number];
}>();

const ui = useUiKit();
const expanded = reactive(new Set<string>());

const activeEntry = computed(() => (props.activeId ? props.index.get(props.activeId) : undefined));
const activePath = computed(() => new Set(activeEntry.value ? [...activeEntry.value.ancestorIds, activeEntry.value.id] : []));

// Keep the active hierarchy open whenever the page changes (other open groups stay as the user left them).
watch(
  () => [props.activeId, props.index] as const,
  () => {
    activeEntry.value?.ancestorIds.forEach((id) => expanded.add(id));
    // Keep the active page visible in long trees.
    void nextTick(() => document.querySelector('.app-nav-panel [aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' }));
  },
  { immediate: true }
);

interface Row {
  entry: NavEntry;
  depth: number;
}

const rows = computed<Row[]>(() => {
  const result: Row[] = [];
  const walk = (ids: string[], depth: number) => {
    for (const id of ids) {
      const entry = props.index.get(id);
      if (!entry) continue;
      result.push({ entry, depth });
      if (entry.childIds.length && expanded.has(id)) walk(entry.childIds, depth + 1);
    }
  };
  walk(props.index.rootIds, 0);
  return result;
});
const visibleDepth = computed(() => (props.rail ? 0 : rows.value.reduce((max, row) => Math.max(max, row.depth), 0)));
watch(visibleDepth, (depth) => emit('depth-change', depth), { immediate: true });
const rootEntries = computed(() => props.index.rootIds.map((id) => props.index.get(id)).filter((entry): entry is NavEntry => !!entry));

const hasChildren = (entry: NavEntry) => entry.childIds.length > 0;
const toggle = (entry: NavEntry) => (expanded.has(entry.id) ? expanded.delete(entry.id) : expanded.add(entry.id));
const indent = (depth: number) => ({ '--nav-depth': String(Math.min(depth, 4)) });

function chooseRailModule(entry: NavEntry) {
  emit('expand');
  if (hasChildren(entry)) expanded.add(entry.id);
}
</script>

<template>
  <nav class="app-nav-panel" :class="{ 'app-nav-panel--rail': rail }" :aria-label="ui.t('mainNavigation')" :dir="ui.direction.value">
    <ul v-if="rail" class="app-nav-panel__list app-nav-panel__list--rail">
      <li v-for="entry in rootEntries" :key="entry.id">
        <v-tooltip :text="entry.title" :location="ui.direction.value === 'rtl' ? 'start' : 'end'">
          <template #activator="{ props: tooltipProps }">
            <component
              :is="entry.to && !hasChildren(entry) ? 'router-link' : 'button'"
              v-bind="tooltipProps"
              :to="entry.to && !hasChildren(entry) ? entry.to : undefined"
              :type="entry.to && !hasChildren(entry) ? undefined : 'button'"
              class="app-nav-panel__rail-item"
              :class="{ 'app-nav-panel__rail-item--active': activePath.has(entry.id) }"
              :aria-label="entry.title"
              :aria-current="activeId === entry.id ? 'page' : undefined"
              :data-nav-id="entry.id"
              @click="entry.to && !hasChildren(entry) ? emit('navigate', entry) : chooseRailModule(entry)"
            >
              <v-icon v-if="typeof entry.icon === 'string'" :icon="entry.icon" />
              <component :is="entry.icon" v-else-if="entry.icon" size="20" stroke-width="1.6" />
              <span v-else aria-hidden="true">{{ entry.title.charAt(0) }}</span>
            </component>
          </template>
        </v-tooltip>
      </li>
    </ul>

    <ul v-else class="app-nav-panel__list" data-test="nav-tree">
      <li v-for="row in rows" :key="row.entry.id" class="app-nav-panel__row" :style="indent(row.depth)" :data-depth="row.depth">
        <button
          v-if="hasChildren(row.entry)"
          type="button"
          class="app-nav-panel__item app-nav-panel__item--group"
          :class="{
            'app-nav-panel__item--module': row.depth === 0,
            'app-nav-panel__item--ancestor': activePath.has(row.entry.id)
          }"
          :aria-expanded="expanded.has(row.entry.id)"
          :data-nav-id="row.entry.id"
          @click="toggle(row.entry)"
        >
          <span v-if="row.depth === 0" class="app-nav-panel__icon" aria-hidden="true">
            <v-icon v-if="typeof row.entry.icon === 'string'" :icon="row.entry.icon" size="20" />
            <component :is="row.entry.icon" v-else-if="row.entry.icon" size="20" stroke-width="1.6" />
            <span v-else class="app-nav-panel__dot" />
          </span>
          <span class="app-nav-panel__title">{{ row.entry.title }}</span>
          <span class="app-nav-panel__count" aria-hidden="true">{{ row.entry.childIds.length }}</span>
          <svg
            class="app-nav-panel__chevron"
            :class="{ 'app-nav-panel__chevron--open': expanded.has(row.entry.id) }"
            viewBox="0 0 24 24"
            aria-hidden="true"
            data-test="nav-chevron"
          >
            <path fill="currentColor" d="M9.3 5.3 8 6.6l5.4 5.4L8 17.4l1.3 1.3 6.7-6.7z" />
          </svg>
        </button>
        <router-link
          v-else-if="row.entry.to"
          :to="row.entry.to"
          class="app-nav-panel__item"
          :class="{ 'app-nav-panel__item--module': row.depth === 0, 'app-nav-panel__item--active': activeId === row.entry.id }"
          :aria-current="activeId === row.entry.id ? 'page' : undefined"
          :data-nav-id="row.entry.id"
          @click="emit('navigate', row.entry)"
        >
          <span v-if="row.depth === 0" class="app-nav-panel__icon" aria-hidden="true">
            <v-icon v-if="typeof row.entry.icon === 'string'" :icon="row.entry.icon" size="20" />
            <component :is="row.entry.icon" v-else-if="row.entry.icon" size="20" stroke-width="1.6" />
            <span v-else class="app-nav-panel__dot" />
          </span>
          <span v-else class="app-nav-panel__leaf-marker" aria-hidden="true" />
          <span class="app-nav-panel__title">{{ row.entry.title }}</span>
        </router-link>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.app-nav-panel {
  min-width: 0;
}
.app-nav-panel__list {
  margin: 0;
  padding: 8px 10px 12px;
  list-style: none;
}
.app-nav-panel__row {
  position: relative;
  padding-inline-start: calc(var(--nav-depth, 0) * 16px);
}
.app-nav-panel__row[data-depth='0'] + .app-nav-panel__row[data-depth='0'] {
  margin-top: 2px;
}
/* Guide line for nested levels, drawn under the parent's content column (inline-start side, RTL/LTR safe). */
.app-nav-panel__row:not([data-depth='0'])::before {
  content: '';
  position: absolute;
  inset-block: 0;
  inset-inline-start: calc(var(--nav-depth, 1) * 16px - 5px);
  border-inline-start: 1px solid rgba(var(--v-theme-on-surface), 0.14);
}
.app-nav-panel__row:has(> .app-nav-panel__item--active)::before,
.app-nav-panel__row:has(> .app-nav-panel__item--ancestor):not([data-depth='0'])::before {
  border-inline-start-color: rgba(var(--v-theme-primary), 0.55);
}
.app-nav-panel__item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  margin-block: 1px;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.82rem;
  line-height: 1.45;
  text-align: start;
  text-decoration: none;
  cursor: pointer;
}
.app-nav-panel__item--module {
  min-height: 40px;
  font-size: 0.86rem;
  font-weight: 500;
}
.app-nav-panel__item:hover {
  background: rgba(var(--v-theme-primary), 0.08);
}
.app-nav-panel__item:focus-visible,
.app-nav-panel__rail-item:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}
.app-nav-panel__item--active {
  background: rgba(var(--v-theme-primary), 0.16);
  color: rgb(var(--v-theme-primary));
  font-weight: 600;
}
.app-nav-panel__item--ancestor {
  color: rgb(var(--v-theme-primary));
  font-weight: 600;
}
.app-nav-panel__icon {
  display: inline-flex;
  flex: 0 0 22px;
  justify-content: center;
}
.app-nav-panel__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.6;
}
/* Long Persian labels wrap instead of being clipped. */
.app-nav-panel__title {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: normal;
}
.app-nav-panel__count {
  flex: 0 0 auto;
  min-width: 22px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgba(var(--v-theme-on-surface), 0.08);
  font-size: 0.68rem;
  line-height: 18px;
  text-align: center;
}
.app-nav-panel__leaf-marker {
  flex: 0 0 auto;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.35;
}
.app-nav-panel__item--active .app-nav-panel__leaf-marker {
  opacity: 1;
}
/*
 * One chevron, rotated: collapsed points to the reading end (right in LTR, left in RTL), expanded
 * points down in both directions. Fixed 16px slot at the row end keeps chevrons aligned at every depth.
 */
.app-nav-panel__chevron {
  flex: 0 0 16px;
  width: 16px;
  height: 16px;
  opacity: 0.65;
}
.app-nav-panel[dir='rtl'] .app-nav-panel__chevron {
  transform: rotate(180deg);
}
/* Higher specificity than the RTL rule above: expanded always points down. */
.app-nav-panel[dir] .app-nav-panel__chevron.app-nav-panel__chevron--open {
  transform: rotate(90deg);
}
.app-nav-panel__list--rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 0;
}
.app-nav-panel__rail-item {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border: 0;
  border-radius: 12px;
  background: none;
  color: inherit;
  cursor: pointer;
}
.app-nav-panel__rail-item:hover {
  background: rgba(var(--v-theme-primary), 0.08);
}
.app-nav-panel__rail-item--active {
  background: rgba(var(--v-theme-primary), 0.16);
  color: rgb(var(--v-theme-primary));
}
@media (prefers-reduced-motion: no-preference) {
  .app-nav-panel__chevron {
    transition: transform 0.18s ease;
  }
}
</style>
