<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useUiKit } from '../../platform/uiKit';
import type { NavEntry, NavIndex } from '../../navigation/types';

/**
 * Modular, drill-down sidebar content for large menu trees. Shows one level at a time: the modules
 * (roots), then the children of the opened group with a "back" header — no deeply nested accordions
 * and a single scroll area. The level containing the current page opens automatically.
 * Rail mode shows only module icons; choosing one emits `expand` so the host can widen the drawer.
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
  /** A routable entry was chosen (e.g. to close a mobile drawer). */
  navigate: [entry: NavEntry];
  /** Rail mode: a module was chosen and the host should expand the drawer. */
  expand: [];
}>();

const ui = useUiKit();
const openGroupId = ref<string | null>(null);
const direction = ref<'forward' | 'back'>('forward');

const activeEntry = computed(() => (props.activeId ? props.index.get(props.activeId) : undefined));
const activeAncestors = computed(() => new Set(activeEntry.value ? [...activeEntry.value.ancestorIds, activeEntry.value.id] : []));

// Follow the current page: show the level that contains it.
watch(
  () => [props.activeId, props.index] as const,
  () => {
    const entry = activeEntry.value;
    openGroupId.value = entry ? entry.parentId : null;
  },
  { immediate: true }
);

const openGroup = computed(() => (openGroupId.value ? props.index.get(openGroupId.value) : undefined));
const levelIds = computed(() => (openGroup.value ? openGroup.value.childIds : props.index.rootIds));
const levelEntries = computed(() => levelIds.value.map((id) => props.index.get(id)).filter((entry): entry is NavEntry => !!entry));
const rootEntries = computed(() => props.index.rootIds.map((id) => props.index.get(id)).filter((entry): entry is NavEntry => !!entry));

const hasChildren = (entry: NavEntry) => entry.childIds.length > 0;

function drillInto(entry: NavEntry) {
  direction.value = 'forward';
  openGroupId.value = entry.id;
}

function goBack() {
  direction.value = 'back';
  openGroupId.value = openGroup.value?.parentId ?? null;
}

function chooseRailModule(entry: NavEntry) {
  emit('expand');
  if (hasChildren(entry)) drillInto(entry);
}
</script>

<template>
  <nav class="app-nav-panel" :class="{ 'app-nav-panel--rail': rail }" :aria-label="ui.t('mainNavigation')" :dir="ui.direction.value">
    <!-- Rail: module icons only -->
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
              :class="{ 'app-nav-panel__rail-item--active': activeAncestors.has(entry.id) }"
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

    <template v-else>
      <button v-if="openGroup" type="button" class="app-nav-panel__back" data-test="nav-back" @click="goBack">
        <span class="app-nav-panel__chevron app-nav-panel__chevron--back" aria-hidden="true" />
        <span class="app-nav-panel__back-text">
          <span class="app-nav-panel__back-label">{{
            ui.t('backTo', { title: openGroup.parentId ? (index.get(openGroup.parentId)?.title ?? '') : ui.t('mainNavigation') })
          }}</span>
          <strong class="app-nav-panel__group-title">{{ openGroup.title }}</strong>
        </span>
      </button>

      <Transition :name="`app-nav-slide-${direction}`" mode="out-in">
        <ul :key="openGroupId ?? 'root'" class="app-nav-panel__list" data-test="nav-level">
          <li v-for="entry in levelEntries" :key="entry.id">
            <button
              v-if="hasChildren(entry)"
              type="button"
              class="app-nav-panel__item"
              :class="{ 'app-nav-panel__item--ancestor': activeAncestors.has(entry.id) }"
              :aria-label="ui.t('openSubmenu', { title: entry.title })"
              :data-nav-id="entry.id"
              @click="drillInto(entry)"
            >
              <span class="app-nav-panel__icon" aria-hidden="true">
                <v-icon v-if="typeof entry.icon === 'string'" :icon="entry.icon" size="20" />
                <component :is="entry.icon" v-else-if="entry.icon" size="20" stroke-width="1.6" />
              </span>
              <span class="app-nav-panel__title">{{ entry.title }}</span>
              <span class="app-nav-panel__count" aria-hidden="true">{{ entry.childIds.length }}</span>
              <span class="app-nav-panel__chevron" aria-hidden="true" />
            </button>
            <router-link
              v-else-if="entry.to"
              :to="entry.to"
              class="app-nav-panel__item"
              :class="{ 'app-nav-panel__item--active': activeId === entry.id }"
              :aria-current="activeId === entry.id ? 'page' : undefined"
              :data-nav-id="entry.id"
              @click="emit('navigate', entry)"
            >
              <span class="app-nav-panel__icon" aria-hidden="true">
                <v-icon v-if="typeof entry.icon === 'string'" :icon="entry.icon" size="20" />
                <component :is="entry.icon" v-else-if="entry.icon" size="20" stroke-width="1.6" />
              </span>
              <span class="app-nav-panel__title">{{ entry.title }}</span>
            </router-link>
          </li>
        </ul>
      </Transition>
    </template>
  </nav>
</template>

<style scoped>
.app-nav-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.app-nav-panel__list {
  margin: 0;
  padding: 8px 12px;
  list-style: none;
}
.app-nav-panel__item,
.app-nav-panel__back {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 42px;
  margin-bottom: 2px;
  padding: 8px 12px;
  border: 0;
  border-radius: 10px;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.86rem;
  text-align: start;
  text-decoration: none;
  cursor: pointer;
}
.app-nav-panel__item:hover {
  background: rgba(var(--v-theme-primary), 0.08);
}
.app-nav-panel__item:focus-visible,
.app-nav-panel__back:focus-visible,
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
}
.app-nav-panel__icon {
  display: inline-flex;
  flex: 0 0 22px;
  justify-content: center;
}
.app-nav-panel__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.app-nav-panel__count {
  min-width: 22px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgba(var(--v-theme-on-surface), 0.08);
  font-size: 0.7rem;
  line-height: 18px;
  text-align: center;
}
.app-nav-panel__chevron {
  width: 7px;
  height: 7px;
  border-top: 2px solid currentColor;
  border-right: 2px solid currentColor;
  opacity: 0.6;
  transform: rotate(45deg);
}
/* Forward points in reading direction; back points against it. */
[dir='rtl'] .app-nav-panel__chevron {
  transform: rotate(-135deg);
}
.app-nav-panel__chevron--back {
  transform: rotate(-135deg);
}
[dir='rtl'] .app-nav-panel__chevron--back {
  transform: rotate(45deg);
}
.app-nav-panel__back {
  margin: 8px 12px 0;
  width: auto;
  background: rgba(var(--v-theme-primary), 0.06);
}
.app-nav-panel__back-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.app-nav-panel__back-label {
  font-size: 0.72rem;
  opacity: 0.7;
}
.app-nav-panel__group-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  .app-nav-slide-forward-enter-active,
  .app-nav-slide-forward-leave-active,
  .app-nav-slide-back-enter-active,
  .app-nav-slide-back-leave-active {
    transition:
      transform 0.16s ease,
      opacity 0.16s ease;
  }
  .app-nav-slide-forward-enter-from,
  .app-nav-slide-back-leave-to {
    opacity: 0;
    transform: translateX(16px);
  }
  .app-nav-slide-forward-leave-to,
  .app-nav-slide-back-enter-from {
    opacity: 0;
    transform: translateX(-16px);
  }
  [dir='rtl'] .app-nav-slide-forward-enter-from,
  [dir='rtl'] .app-nav-slide-back-leave-to {
    transform: translateX(-16px);
  }
  [dir='rtl'] .app-nav-slide-forward-leave-to,
  [dir='rtl'] .app-nav-slide-back-enter-from {
    transform: translateX(16px);
  }
}
</style>
