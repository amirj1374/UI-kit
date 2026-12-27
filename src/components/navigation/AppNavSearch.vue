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

<style scoped src="@/components/navigation/AppNavSearch.css"></style>
