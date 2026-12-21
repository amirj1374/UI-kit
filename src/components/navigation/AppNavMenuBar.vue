<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { routerKey } from 'vue-router';
import { useUiKit } from '../../platform/uiKit';
import type { NavEntry, NavIndex } from '../../navigation/types';

/**
 * Horizontal navigation (menubar) with cascading flyouts over the same `NavIndex` as the sidebar,
 * search and breadcrumbs: any depth, no flattening.
 * - Top-level modules open a dropdown; parents open their children in an adjacent flyout (toward the
 *   left in RTL, the right in LTR), flipped or clamped to stay inside the viewport.
 * - Click/Enter/Space opens and closes; hover is a convenience once a menu is open.
 * - Keyboard follows the WAI-ARIA menubar pattern (arrows, Home/End, Enter, Escape, Tab).
 * - Panels use fixed positioning measured from their anchors, so header overflow cannot clip them.
 */
const props = withDefaults(
  defineProps<{
    index: NavIndex;
    activeId?: string | null;
    /** Top-level items shown in the bar; the rest move to a "more" menu. */
    maxVisible?: number;
  }>(),
  { activeId: null, maxVisible: 6 }
);
const emit = defineEmits<{ navigate: [entry: NavEntry] }>();

const MORE_ID = '__more';
const HOVER_DELAY = 140;
const ui = useUiKit();
const router = inject(routerKey, null);
const root = ref<HTMLElement | null>(null);
const uid = `app-nav-menubar-${Math.random().toString(36).slice(2, 8)}`;
const rtl = computed(() => ui.direction.value === 'rtl');

const visibleRootIds = computed(() => props.index.rootIds.slice(0, props.maxVisible));
const overflowRootIds = computed(() => props.index.rootIds.slice(props.maxVisible));
const topIds = computed(() => (overflowRootIds.value.length ? [...visibleRootIds.value, MORE_ID] : visibleRootIds.value));

const entry = (id: string) => props.index.get(id);
const titleOf = (id: string) => (id === MORE_ID ? ui.t('more') : (entry(id)?.title ?? ''));
const childIdsOf = (id: string) => (id === MORE_ID ? overflowRootIds.value : (entry(id)?.childIds ?? []));
const isParent = (id: string) => childIdsOf(id).length > 0;

const activePath = computed(() => {
  const active = props.activeId ? entry(props.activeId) : undefined;
  const ids = new Set(active ? [...active.ancestorIds, active.id] : []);
  if (overflowRootIds.value.some((id) => ids.has(id))) ids.add(MORE_ID);
  return ids;
});

/** openPath[0] is the open top-level item; panel k lists the children of openPath[k]. */
const openPath = ref<string[]>([]);
const panels = computed(() => openPath.value.map((id) => ({ parentId: id, childIds: childIdsOf(id) })));
const focusedTop = ref(0);

const topId = (id: string) => `${uid}-top-${id}`;
const panelId = (level: number) => `${uid}-panel-${level}`;
const rowId = (level: number, id: string) => `${uid}-row-${level}-${id}`;
const topEl = (id: string) => document.getElementById(topId(id));
const rowEl = (level: number, id: string) => document.getElementById(rowId(level, id));
const panelEl = (level: number) => document.getElementById(panelId(level));

// ---------------------------------------------------------------------------------------------
// Positioning: measure each panel, place it next to its anchor, flip toward the other side when it
// does not fit, clamp to the viewport as a last resort, and keep vertical overflow inside the panel.
// ---------------------------------------------------------------------------------------------
const panelStyles = ref<Record<string, string>[]>([]);
const MARGIN = 8;

async function place() {
  await nextTick();
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const placed: { left: number; top: number; width: number }[] = [];
  const styles: Record<string, string>[] = [];
  for (let level = 0; level < openPath.value.length; level++) {
    const panel = panelEl(level);
    if (!panel) break;
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    let left: number;
    let top: number;
    if (level === 0) {
      const anchor = topEl(openPath.value[0])?.getBoundingClientRect();
      if (!anchor) break;
      left = rtl.value ? anchor.right - width : anchor.left;
      // Drop below the host bar (e.g. the app header), never over it.
      const bar = root.value?.closest('.v-toolbar, header')?.getBoundingClientRect();
      top = Math.max(anchor.bottom + 4, bar ? bar.bottom + 2 : 0);
    } else {
      const previous = placed[level - 1];
      const row = rowEl(level - 1, openPath.value[level]);
      const previousPanel = panelEl(level - 1);
      if (!row || !previousPanel) break;
      const rowTop = row.getBoundingClientRect().top - previousPanel.getBoundingClientRect().top + previous.top;
      const toLeft = previous.left - width + 2;
      const toRight = previous.left + previous.width - 2;
      const fitsLeft = toLeft >= MARGIN;
      const fitsRight = toRight + width <= viewportWidth - MARGIN;
      if (rtl.value) left = fitsLeft || !fitsRight ? toLeft : toRight;
      else left = fitsRight || !fitsLeft ? toRight : toLeft;
      top = rowTop - 5;
    }
    left = Math.max(MARGIN, Math.min(left, viewportWidth - width - MARGIN));
    top = Math.max(MARGIN, Math.min(top, viewportHeight - height - MARGIN));
    placed.push({ left, top, width });
    styles.push({ left: `${left}px`, top: `${top}px`, visibility: 'visible' });
  }
  panelStyles.value = styles;
}
watch(openPath, () => void place());

// ---------------------------------------------------------------------------------------------
// Opening, closing, navigation
// ---------------------------------------------------------------------------------------------
function closeAll() {
  openPath.value = [];
  clearHover();
}
function openTop(id: string) {
  openPath.value = isParent(id) ? [id] : [];
}
/** Opens the submenu of `id`, a parent row inside panel `level`. */
function openSub(level: number, id: string) {
  openPath.value = [...openPath.value.slice(0, level + 1), id];
}
function go(id: string) {
  const target = entry(id);
  if (!target?.to) return;
  emit('navigate', target);
  closeAll();
  if (router) void router.push(target.to);
}
const hrefOf = (id: string) => {
  const to = entry(id)?.to;
  if (!to) return undefined;
  return router ? router.resolve(to).href : to;
};

function focusTop(index: number) {
  const count = topIds.value.length;
  focusedTop.value = (index + count) % count;
  topEl(topIds.value[focusedTop.value])?.focus();
}
async function focusRow(level: number, index: number) {
  await nextTick();
  await place();
  const ids = panels.value[level]?.childIds ?? [];
  if (!ids.length) return;
  rowEl(level, ids[(index + ids.length) % ids.length])?.focus();
}

// ---------------------------------------------------------------------------------------------
// Mouse
// ---------------------------------------------------------------------------------------------
function onTopClick(id: string, index: number) {
  focusedTop.value = index;
  if (!isParent(id)) return go(id);
  if (openPath.value[0] === id) closeAll();
  else openTop(id);
}
function onTopEnter(id: string) {
  // Menubar convention: once a menu is open, pointing at another module switches to it.
  if (openPath.value.length && openPath.value[0] !== id) openTop(id);
}
function onRowClick(level: number, id: string) {
  if (!isParent(id)) return go(id);
  if (openPath.value[level + 1] === id) openPath.value = openPath.value.slice(0, level + 1);
  else openSub(level, id);
}
let hoverTimer: ReturnType<typeof setTimeout> | undefined;
function clearHover() {
  if (hoverTimer) clearTimeout(hoverTimer);
  hoverTimer = undefined;
}
function onRowEnter(level: number, id: string) {
  clearHover();
  hoverTimer = setTimeout(() => {
    if (isParent(id)) {
      if (openPath.value[level + 1] !== id) openSub(level, id);
    } else if (openPath.value.length > level + 1) openPath.value = openPath.value.slice(0, level + 1);
  }, HOVER_DELAY);
}

// ---------------------------------------------------------------------------------------------
// Keyboard (WAI-ARIA menubar). "Forward" is the reading direction: ArrowLeft in RTL, ArrowRight in LTR.
// ---------------------------------------------------------------------------------------------
const forwardKey = computed(() => (rtl.value ? 'ArrowLeft' : 'ArrowRight'));
const backwardKey = computed(() => (rtl.value ? 'ArrowRight' : 'ArrowLeft'));

function onTopKeydown(event: KeyboardEvent, id: string, index: number) {
  const key = event.key;
  if (key === forwardKey.value || key === backwardKey.value) {
    event.preventDefault();
    const wasOpen = openPath.value.length > 0;
    focusTop(index + (key === forwardKey.value ? 1 : -1));
    if (wasOpen) openTop(topIds.value[focusedTop.value]);
  } else if (key === 'Home' || key === 'End') {
    event.preventDefault();
    focusTop(key === 'Home' ? 0 : topIds.value.length - 1);
  } else if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') {
    event.preventDefault();
    if (!isParent(id)) {
      if (key === 'Enter' || key === ' ') go(id);
      return;
    }
    openTop(id);
    void focusRow(0, key === 'ArrowUp' ? -1 : 0);
  } else if (key === 'Escape' && openPath.value.length) {
    event.preventDefault();
    closeAll();
  }
}

function onRowKeydown(event: KeyboardEvent, level: number, id: string, index: number) {
  const key = event.key;
  const count = panels.value[level]?.childIds.length ?? 0;
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    event.preventDefault();
    void focusRow(level, index + (key === 'ArrowDown' ? 1 : -1));
  } else if (key === 'Home' || key === 'End') {
    event.preventDefault();
    void focusRow(level, key === 'Home' ? 0 : count - 1);
  } else if (key === 'Enter' || key === ' ' || (key === forwardKey.value && isParent(id))) {
    event.preventDefault();
    if (!isParent(id)) return go(id);
    openSub(level, id);
    void focusRow(level + 1, 0);
  } else if (key === 'Escape' || key === backwardKey.value) {
    event.preventDefault();
    if (level === 0) {
      const top = openPath.value[0];
      closeAll();
      topEl(top)?.focus();
    } else {
      const parent = openPath.value[level];
      openPath.value = openPath.value.slice(0, level);
      rowEl(level - 1, parent)?.focus();
    }
  } else if (key === forwardKey.value && level === 0) {
    // Leaf at the first level: move to the next module, as in a menubar.
    event.preventDefault();
    const next = (topIds.value.indexOf(openPath.value[0]) + 1) % topIds.value.length;
    focusTop(next);
    openTop(topIds.value[next]);
    if (isParent(topIds.value[next])) void focusRow(0, 0);
  } else if (key === 'Tab') {
    closeAll();
  }
}

// ---------------------------------------------------------------------------------------------
// Global listeners
// ---------------------------------------------------------------------------------------------
function onDocumentPointer(event: Event) {
  if (openPath.value.length && root.value && !root.value.contains(event.target as Node)) closeAll();
}
function onViewportChange() {
  if (openPath.value.length) void place();
}
watch(
  () => props.activeId,
  () => closeAll()
);
onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointer);
  window.addEventListener('resize', onViewportChange);
});
onBeforeUnmount(() => {
  clearHover();
  document.removeEventListener('pointerdown', onDocumentPointer);
  window.removeEventListener('resize', onViewportChange);
});
</script>

<template>
  <nav ref="root" class="app-nav-menubar" :aria-label="ui.t('primaryNavigation')" :dir="ui.direction.value" data-test="nav-menubar">
    <ul class="app-nav-menubar__bar" role="menubar" :aria-label="ui.t('primaryNavigation')">
      <li v-for="(id, index) in topIds" :key="id" role="none" class="app-nav-menubar__top-item">
        <component
          :is="isParent(id) ? 'button' : 'a'"
          :id="topId(id)"
          :type="isParent(id) ? 'button' : undefined"
          :href="isParent(id) ? undefined : hrefOf(id)"
          role="menuitem"
          class="app-nav-menubar__top"
          :class="{
            'app-nav-menubar__top--active': activePath.has(id),
            'app-nav-menubar__top--open': openPath[0] === id
          }"
          :tabindex="index === focusedTop ? 0 : -1"
          :title="titleOf(id)"
          :aria-haspopup="isParent(id) ? 'menu' : undefined"
          :aria-expanded="isParent(id) ? openPath[0] === id : undefined"
          :aria-controls="isParent(id) && openPath[0] === id ? panelId(0) : undefined"
          :aria-current="activeId === id ? 'page' : undefined"
          :data-nav-id="id"
          @click.prevent="onTopClick(id, index)"
          @mouseenter="onTopEnter(id)"
          @keydown="onTopKeydown($event, id, index)"
          @focus="focusedTop = index"
        >
          <span class="app-nav-menubar__top-title">{{ titleOf(id) }}</span>
          <svg v-if="isParent(id)" class="app-nav-menubar__caret" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M5.3 9.3 6.7 8l5.3 5.4L17.3 8l1.4 1.3-6.7 6.7z" />
          </svg>
        </component>
      </li>
    </ul>

    <ul
      v-for="(panel, level) in panels"
      :id="panelId(level)"
      :key="`${level}-${panel.parentId}`"
      class="app-nav-menubar__panel"
      role="menu"
      :aria-labelledby="level === 0 ? topId(panel.parentId) : rowId(level - 1, panel.parentId)"
      :style="panelStyles[level] ?? { visibility: 'hidden' }"
      :data-flyout-level="level"
      @scroll.passive="openPath.length > level + 1 && place()"
    >
      <li v-for="(childId, index) in panel.childIds" :key="childId" role="none">
        <component
          :is="isParent(childId) ? 'button' : 'a'"
          :id="rowId(level, childId)"
          :type="isParent(childId) ? 'button' : undefined"
          :href="isParent(childId) ? undefined : hrefOf(childId)"
          role="menuitem"
          tabindex="-1"
          class="app-nav-menubar__row"
          :class="{
            'app-nav-menubar__row--parent': isParent(childId),
            'app-nav-menubar__row--open': openPath[level + 1] === childId,
            'app-nav-menubar__row--ancestor': isParent(childId) && activePath.has(childId),
            'app-nav-menubar__row--active': activeId === childId
          }"
          :aria-haspopup="isParent(childId) ? 'menu' : undefined"
          :aria-expanded="isParent(childId) ? openPath[level + 1] === childId : undefined"
          :aria-controls="openPath[level + 1] === childId ? panelId(level + 1) : undefined"
          :aria-current="activeId === childId ? 'page' : undefined"
          :data-nav-id="childId"
          @click.prevent="onRowClick(level, childId)"
          @mouseenter="onRowEnter(level, childId)"
          @mouseleave="clearHover"
          @keydown="onRowKeydown($event, level, childId, index)"
        >
          <span class="app-nav-menubar__row-title">{{ titleOf(childId) }}</span>
          <span v-if="isParent(childId)" class="app-nav-menubar__count" aria-hidden="true">{{ childIdsOf(childId).length }}</span>
          <svg v-if="isParent(childId)" class="app-nav-menubar__chevron" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M9.3 5.3 8 6.6l5.4 5.4L8 17.4l1.3 1.3 6.7-6.7z" />
          </svg>
        </component>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.app-nav-menubar {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}
.app-nav-menubar__bar {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 2px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}
.app-nav-menubar__top-item {
  min-width: 0;
}
.app-nav-menubar__top {
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 190px;
  height: 40px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: rgba(var(--v-theme-on-surface), 0.85);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}
.app-nav-menubar__top-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-nav-menubar__top:hover,
.app-nav-menubar__top--open {
  background: rgba(var(--v-theme-primary), 0.08);
  color: rgb(var(--v-theme-primary));
}
.app-nav-menubar__top--active {
  color: rgb(var(--v-theme-primary));
  box-shadow: inset 0 -2px 0 rgb(var(--v-theme-primary));
}
.app-nav-menubar__top:focus-visible,
.app-nav-menubar__row:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}
.app-nav-menubar__caret {
  flex: 0 0 16px;
  width: 16px;
  height: 16px;
  opacity: 0.7;
}
.app-nav-menubar__top--open .app-nav-menubar__caret {
  transform: rotate(180deg);
}

/* Flyout panels: fixed, measured positions; above the header and page content. */
.app-nav-menubar__panel {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 2010;
  width: max-content;
  min-width: 220px;
  max-width: min(320px, calc(100vw - 16px));
  max-height: min(70vh, calc(100vh - 96px));
  margin: 0;
  padding: 6px;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  border-radius: 10px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.14);
  list-style: none;
}
.app-nav-menubar__row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  padding: 7px 10px;
  border: 0;
  border-radius: 7px;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.84rem;
  line-height: 1.45;
  text-align: start;
  text-decoration: none;
  cursor: pointer;
}
.app-nav-menubar__row:hover,
.app-nav-menubar__row--open {
  background: rgba(var(--v-theme-primary), 0.08);
}
.app-nav-menubar__row--ancestor {
  color: rgb(var(--v-theme-primary));
  font-weight: 600;
}
.app-nav-menubar__row--active {
  background: rgba(var(--v-theme-primary), 0.16);
  color: rgb(var(--v-theme-primary));
  font-weight: 600;
}
/* Long Persian labels wrap instead of being cut off. */
.app-nav-menubar__row-title {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.app-nav-menubar__count {
  flex: 0 0 auto;
  min-width: 22px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgba(var(--v-theme-on-surface), 0.08);
  font-size: 0.68rem;
  line-height: 18px;
  text-align: center;
}
/* Submenu indicator points where the flyout opens: right in LTR, left in RTL. */
.app-nav-menubar__chevron {
  flex: 0 0 16px;
  width: 16px;
  height: 16px;
  opacity: 0.65;
}
.app-nav-menubar[dir='rtl'] .app-nav-menubar__chevron {
  transform: rotate(180deg);
}
@media (prefers-reduced-motion: no-preference) {
  .app-nav-menubar__caret {
    transition: transform 0.15s ease;
  }
}
</style>
