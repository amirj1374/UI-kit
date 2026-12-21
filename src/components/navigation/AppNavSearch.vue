<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { routerKey } from 'vue-router';
import { useUiKit } from '../../platform/uiKit';
import { searchNav } from '../../navigation/search';
import type { NavEntry, NavIndex } from '../../navigation/types';
import type { NavHistory } from '../../navigation/history';
import { isNavSearchShortcut, NAV_SHORTCUT_LISTENER_OPTIONS } from '../../navigation/shortcut';

/**
 * Always-visible header menu search with results in a dropdown anchored to the input.
 * Ctrl+K / Cmd+K focuses it; when the input is not visible (e.g. hidden on mobile) the shortcut emits
 * `request-palette` so the host can open the compact AppCommandPalette instead.
 */
const props = defineProps<{ index: NavIndex; history?: NavHistory | null }>();
const emit = defineEmits<{ select: [entry: NavEntry]; 'request-palette': [] }>();

const ui = useUiKit();
const router = inject(routerKey, null);
const root = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const query = ref('');
const open = ref(false);
const activeIndex = ref(0);
const listboxId = `app-nav-search-${Math.random().toString(36).slice(2, 8)}`;
const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || '');

const sections = computed(() => {
  if (query.value.trim()) return [{ key: 'results', title: '', entries: searchNav(props.index, query.value, 12).map((r) => r.entry) }];
  const favorites = props.history?.favorites(props.index) ?? [];
  const ids = new Set(favorites.map((entry) => entry.id));
  const recents = (props.history?.recents(props.index) ?? []).filter((entry) => !ids.has(entry.id)).slice(0, 6);
  return [
    { key: 'favorites', title: ui.t('favoriteMenus'), entries: favorites },
    { key: 'recents', title: ui.t('recentMenus'), entries: recents }
  ].filter((section) => section.entries.length);
});
const flat = computed(() => sections.value.flatMap((section) => section.entries));
const offsetOf = (sectionIndex: number) =>
  sections.value.slice(0, sectionIndex).reduce((total, section) => total + section.entries.length, 0);
const optionId = (index: number) => `${listboxId}-option-${index}`;
const pathText = (entry: NavEntry) => entry.pathTitles.slice(0, -1).join(ui.direction.value === 'rtl' ? ' ‹ ' : ' › ');

watch(query, (value) => {
  activeIndex.value = 0;
  if (value.trim()) open.value = true;
});
// Fixed positioning measured from the field, so a header with overflow:hidden cannot clip the dropdown.
const popoverStyle = ref<Record<string, string>>({});
function place() {
  const rect = root.value?.getBoundingClientRect();
  if (rect) popoverStyle.value = { top: `${rect.bottom + 6}px`, left: `${rect.left}px`, width: `${rect.width}px` };
}
watch(open, (value) => value && place());

function select(entry: NavEntry | undefined) {
  if (!entry?.to) return;
  emit('select', entry);
  open.value = false;
  query.value = '';
  input.value?.blur();
  if (router) void router.push(entry.to);
}

function move(step: number) {
  const count = flat.value.length;
  if (!count) return;
  open.value = true;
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
    open.value = false;
    input.value?.blur();
  }
}

function onShortcut(event: KeyboardEvent) {
  if (!isNavSearchShortcut(event)) return;
  // Synchronous, before any await: the browser's own Ctrl+K (address-bar search) must not run.
  event.preventDefault();
  if (input.value && input.value.offsetParent !== null) {
    input.value.focus();
    input.value.select();
    open.value = true;
  } else emit('request-palette');
}
function onDocumentPointer(event: Event) {
  if (root.value && !root.value.contains(event.target as Node)) open.value = false;
}
onMounted(() => {
  window.addEventListener('keydown', onShortcut, NAV_SHORTCUT_LISTENER_OPTIONS);
  window.addEventListener('resize', place);
  document.addEventListener('pointerdown', onDocumentPointer);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onShortcut, NAV_SHORTCUT_LISTENER_OPTIONS);
  window.removeEventListener('resize', place);
  document.removeEventListener('pointerdown', onDocumentPointer);
});
defineExpose({ focus: () => input.value?.focus() });
</script>

<template>
  <div ref="root" class="app-nav-search" :dir="ui.direction.value">
    <div class="app-nav-search__field">
      <svg class="app-nav-search__icon" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M9.5 3a6.5 6.5 0 0 1 5.2 10.4l5.4 5.4-1.4 1.4-5.4-5.4A6.5 6.5 0 1 1 9.5 3m0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9"
        />
      </svg>
      <input
        ref="input"
        v-model="query"
        type="search"
        class="app-nav-search__input"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="open && flat.length > 0"
        :aria-controls="listboxId"
        :aria-activedescendant="open && flat.length ? optionId(activeIndex) : undefined"
        :aria-label="ui.t('searchMenus')"
        :placeholder="ui.t('searchMenus')"
        data-test="nav-search-input"
        @focus="open = true"
        @keydown="onKeydown"
      />
      <kbd class="app-nav-search__kbd" aria-hidden="true">{{ isMac ? '⌘' : 'Ctrl' }} K</kbd>
    </div>

    <div v-if="open && (flat.length || query.trim())" class="app-nav-search__popover" :style="popoverStyle" data-test="nav-search-popover">
      <ul v-if="flat.length" :id="listboxId" role="listbox" class="app-nav-search__list" :aria-label="ui.t('searchMenus')">
        <template v-for="(section, sectionIndex) in sections" :key="section.key">
          <li v-if="section.title" role="presentation" class="app-nav-search__section">{{ section.title }}</li>
          <li
            v-for="(entry, entryIndex) in section.entries"
            :id="optionId(offsetOf(sectionIndex) + entryIndex)"
            :key="`${section.key}-${entry.id}`"
            role="option"
            class="app-nav-search__option"
            :class="{ 'app-nav-search__option--active': offsetOf(sectionIndex) + entryIndex === activeIndex }"
            :aria-selected="offsetOf(sectionIndex) + entryIndex === activeIndex"
            :data-nav-id="entry.id"
            @mousemove="activeIndex = offsetOf(sectionIndex) + entryIndex"
            @mousedown.prevent
            @click="select(entry)"
          >
            <span class="app-nav-search__text">
              <span class="app-nav-search__title">{{ entry.title }}</span>
              <span v-if="entry.pathTitles.length > 1" class="app-nav-search__path">{{ pathText(entry) }}</span>
            </span>
            <button
              v-if="history"
              type="button"
              tabindex="-1"
              class="app-nav-search__pin"
              :class="{ 'app-nav-search__pin--on': history.isFavorite(entry.id) }"
              :aria-pressed="history.isFavorite(entry.id)"
              :aria-label="ui.t(history.isFavorite(entry.id) ? 'removeFavorite' : 'addFavorite', { title: entry.title })"
              data-test="nav-search-pin"
              @mousedown.prevent
              @click.stop="history.toggleFavorite(entry.id)"
            >
              {{ history.isFavorite(entry.id) ? '★' : '☆' }}
            </button>
          </li>
        </template>
      </ul>
      <p v-else class="app-nav-search__empty" role="status">{{ ui.t('noMenuResults', { query: query.trim() }) }}</p>
    </div>
  </div>
</template>

<style scoped>
.app-nav-search {
  position: relative;
  width: min(420px, 100%);
}
.app-nav-search__field {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding-inline: 12px 8px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.14);
  border-radius: 10px;
  background: rgba(var(--v-theme-on-surface), 0.03);
}
.app-nav-search__field:focus-within {
  border-color: rgb(var(--v-theme-primary));
  box-shadow: 0 0 0 3px rgba(var(--v-theme-primary), 0.15);
}
.app-nav-search__icon {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  opacity: 0.6;
}
.app-nav-search__input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.86rem;
}
.app-nav-search__kbd {
  padding: 1px 6px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.2);
  border-radius: 5px;
  font-size: 0.7rem;
  opacity: 0.7;
  white-space: nowrap;
}
.app-nav-search__popover {
  position: fixed;
  z-index: 2000;
  max-height: min(60vh, 440px);
  overflow-y: auto;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
}
.app-nav-search__list {
  margin: 0;
  padding: 6px;
  list-style: none;
}
.app-nav-search__section {
  padding: 8px 10px 4px;
  font-size: 0.72rem;
  font-weight: 600;
  opacity: 0.7;
}
.app-nav-search__option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  cursor: pointer;
}
.app-nav-search__option--active {
  background: rgba(var(--v-theme-primary), 0.12);
}
.app-nav-search__text {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
}
.app-nav-search__title {
  font-size: 0.86rem;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.app-nav-search__path {
  overflow: hidden;
  font-size: 0.74rem;
  opacity: 0.7;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-nav-search__pin {
  border: 0;
  background: none;
  color: inherit;
  font-size: 1.05rem;
  cursor: pointer;
  opacity: 0.5;
}
.app-nav-search__pin--on {
  color: rgb(var(--v-theme-warning));
  opacity: 1;
}
.app-nav-search__empty {
  margin: 0;
  padding: 16px;
  font-size: 0.84rem;
  text-align: center;
  opacity: 0.75;
}
</style>
