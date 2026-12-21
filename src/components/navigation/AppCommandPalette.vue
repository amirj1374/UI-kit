<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from 'vue';
import { routerKey } from 'vue-router';
import { useUiKit } from '../../platform/uiKit';
import { searchNav } from '../../navigation/search';
import type { NavEntry, NavIndex } from '../../navigation/types';
import type { NavHistory } from '../../navigation/history';

/**
 * Global menu search (open with Ctrl+K / Cmd+K via `useCommandPaletteShortcut`). Searches titles,
 * aliases and full paths of the permission-filtered index; shows favorites and recent pages when the
 * query is empty. Navigates with the host router when one is installed, and always emits `select`.
 */
const props = defineProps<{
  modelValue: boolean;
  index: NavIndex;
  history?: NavHistory | null;
}>();

const emit = defineEmits<{
  'update:modelValue': [open: boolean];
  select: [entry: NavEntry];
}>();

const ui = useUiKit();
const router = inject(routerKey, null);
const query = ref('');
const activeIndex = ref(0);
const input = ref<HTMLInputElement | null>(null);
const listboxId = `app-command-palette-${Math.random().toString(36).slice(2, 8)}`;

interface Section {
  key: string;
  title?: string;
  entries: NavEntry[];
}

const sections = computed<Section[]>(() => {
  if (query.value.trim()) {
    return [{ key: 'results', entries: searchNav(props.index, query.value).map((result) => result.entry) }];
  }
  const favorites = props.history?.favorites(props.index) ?? [];
  const favoriteIds = new Set(favorites.map((entry) => entry.id));
  const recents = (props.history?.recents(props.index) ?? []).filter((entry) => !favoriteIds.has(entry.id));
  return [
    { key: 'favorites', title: ui.t('favoriteMenus'), entries: favorites },
    { key: 'recents', title: ui.t('recentMenus'), entries: recents }
  ].filter((section) => section.entries.length > 0);
});

const flat = computed(() => sections.value.flatMap((section) => section.entries));
const optionId = (index: number) => `${listboxId}-option-${index}`;
const separator = computed(() => (ui.direction.value === 'rtl' ? ' ‹ ' : ' › '));
const pathText = (entry: NavEntry) => entry.pathTitles.slice(0, -1).join(separator.value);

watch(query, () => (activeIndex.value = 0));
watch(
  () => props.modelValue,
  async (open) => {
    if (!open) return;
    query.value = '';
    activeIndex.value = 0;
    await nextTick();
    input.value?.focus();
  }
);

function close() {
  emit('update:modelValue', false);
}

function select(entry: NavEntry | undefined) {
  if (!entry?.to) return;
  emit('select', entry);
  close();
  if (router) void router.push(entry.to);
}

function move(step: number) {
  const count = flat.value.length;
  if (!count) return;
  activeIndex.value = (activeIndex.value + step + count) % count;
  void nextTick(() => document.getElementById(optionId(activeIndex.value))?.scrollIntoView?.({ block: 'nearest' }));
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    move(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    move(-1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    select(flat.value[activeIndex.value]);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    close();
  }
}

const flatIndexOf = (sectionIndex: number, entryIndex: number) =>
  sections.value.slice(0, sectionIndex).reduce((total, section) => total + section.entries.length, 0) + entryIndex;
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="640"
    scrollable
    class="app-command-palette"
    :aria-label="ui.t('searchMenus')"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="app-command-palette__card" :dir="ui.direction.value">
      <div class="app-command-palette__search">
        <input
          ref="input"
          v-model="query"
          class="app-command-palette__input"
          type="search"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="flat.length > 0"
          :aria-controls="listboxId"
          :aria-activedescendant="flat.length ? optionId(activeIndex) : undefined"
          :aria-label="ui.t('searchMenus')"
          :placeholder="ui.t('searchMenus')"
          data-test="command-palette-input"
          @keydown="onKeydown"
        />
        <kbd class="app-command-palette__kbd" aria-hidden="true">Esc</kbd>
      </div>

      <div class="app-command-palette__body">
        <ul v-if="flat.length" :id="listboxId" role="listbox" class="app-command-palette__list" :aria-label="ui.t('searchMenus')">
          <template v-for="(section, sectionIndex) in sections" :key="section.key">
            <li v-if="section.title" role="presentation" class="app-command-palette__section">{{ section.title }}</li>
            <li
              v-for="(entry, entryIndex) in section.entries"
              :id="optionId(flatIndexOf(sectionIndex, entryIndex))"
              :key="`${section.key}-${entry.id}`"
              role="option"
              class="app-command-palette__option"
              :class="{ 'app-command-palette__option--active': flatIndexOf(sectionIndex, entryIndex) === activeIndex }"
              :aria-selected="flatIndexOf(sectionIndex, entryIndex) === activeIndex"
              :data-nav-id="entry.id"
              @mousemove="activeIndex = flatIndexOf(sectionIndex, entryIndex)"
              @click="select(entry)"
            >
              <span class="app-command-palette__text">
                <span class="app-command-palette__title">{{ entry.title }}</span>
                <span v-if="entry.pathTitles.length > 1" class="app-command-palette__path">{{ pathText(entry) }}</span>
              </span>
              <button
                v-if="history"
                type="button"
                class="app-command-palette__pin"
                :class="{ 'app-command-palette__pin--on': history.isFavorite(entry.id) }"
                :aria-pressed="history.isFavorite(entry.id)"
                :aria-label="ui.t(history.isFavorite(entry.id) ? 'removeFavorite' : 'addFavorite', { title: entry.title })"
                tabindex="-1"
                data-test="command-palette-pin"
                @click.stop="history.toggleFavorite(entry.id)"
              >
                {{ history.isFavorite(entry.id) ? '★' : '☆' }}
              </button>
            </li>
          </template>
        </ul>
        <p v-else-if="query.trim()" class="app-command-palette__empty" role="status">
          {{ ui.t('noMenuResults', { query: query.trim() }) }}
        </p>
        <p v-else class="app-command-palette__empty">{{ ui.t('menuSearchHint') }}</p>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.app-command-palette__card {
  overflow: hidden;
}
.app-command-palette__search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}
.app-command-palette__input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 1rem;
}
.app-command-palette__kbd {
  padding: 2px 6px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.2);
  border-radius: 4px;
  font-size: 0.75rem;
  opacity: 0.7;
}
.app-command-palette__body {
  max-height: min(60vh, 480px);
  overflow-y: auto;
}
.app-command-palette__list {
  margin: 0;
  padding: 6px;
  list-style: none;
}
.app-command-palette__section {
  padding: 10px 10px 4px;
  font-size: 0.75rem;
  font-weight: 600;
  opacity: 0.7;
}
.app-command-palette__option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
}
.app-command-palette__option--active {
  background: rgba(var(--v-theme-primary), 0.12);
}
.app-command-palette__text {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
}
.app-command-palette__title {
  font-weight: 500;
}
.app-command-palette__path {
  overflow: hidden;
  font-size: 0.78rem;
  opacity: 0.7;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-command-palette__pin {
  border: 0;
  background: none;
  color: inherit;
  font-size: 1.1rem;
  cursor: pointer;
  opacity: 0.5;
}
.app-command-palette__pin--on {
  color: rgb(var(--v-theme-warning));
  opacity: 1;
}
.app-command-palette__empty {
  margin: 0;
  padding: 24px 16px;
  text-align: center;
  opacity: 0.75;
}
</style>
