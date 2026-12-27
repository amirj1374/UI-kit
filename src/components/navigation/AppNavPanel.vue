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
          <span
            v-if="row.depth === 0 || row.entry.icon"
            class="app-nav-panel__icon"
            :class="{ 'app-nav-panel__icon--nested': row.depth > 0 }"
            aria-hidden="true"
          >
            <v-icon v-if="typeof row.entry.icon === 'string'" :icon="row.entry.icon" :size="row.depth === 0 ? 20 : 16" />
            <component :is="row.entry.icon" v-else-if="row.entry.icon" :size="row.depth === 0 ? 20 : 16" stroke-width="1.6" />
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
          <span
            v-if="row.depth === 0 || row.entry.icon"
            class="app-nav-panel__icon"
            :class="{ 'app-nav-panel__icon--nested': row.depth > 0 }"
            aria-hidden="true"
          >
            <v-icon v-if="typeof row.entry.icon === 'string'" :icon="row.entry.icon" :size="row.depth === 0 ? 20 : 16" />
            <component :is="row.entry.icon" v-else-if="row.entry.icon" :size="row.depth === 0 ? 20 : 16" stroke-width="1.6" />
            <span v-else class="app-nav-panel__dot" />
          </span>
          <span v-else class="app-nav-panel__leaf-marker" aria-hidden="true" />
          <span class="app-nav-panel__title">{{ row.entry.title }}</span>
        </router-link>
      </li>
    </ul>
  </nav>
</template>

<style scoped src="@/components/navigation/AppNavPanel.css"></style>
