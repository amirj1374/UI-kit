<script setup lang="ts">
import type { Component } from 'vue';
import { computed } from 'vue';
import NavCollapse from './NavCollapse/NavCollapse.vue';
import NavGroup from './NavGroup/NavGroup.vue';
import NavItem from './NavItem/NavItem.vue';
import type { MenuItem } from '@/types/components/layout/menu';
import { PerfectScrollbar } from 'vue3-perfect-scrollbar';
import { useDisplay } from 'vuetify';
import { useUiKit } from '../../platform/uiKit';

const ui = useUiKit();

const props = defineProps<{
  sidebarItems: MenuItem[];
  getFilteredSidebarItems: () => MenuItem[];
  logoComponent: Component | string;
  sidebarDrawer: boolean;
  miniSidebar: boolean;
  version?: string;
}>();

const emit = defineEmits<{
  (e: 'update:sidebarDrawer', value: boolean): void;
}>();

const { width: viewportWidth } = useDisplay();
const isMobileDrawer = computed(() => viewportWidth.value < 1280);
const mobileDrawerWidth = computed(() => {
  if (viewportWidth.value < 600) return Math.max(280, Math.min(viewportWidth.value * 0.88, 360));
  return Math.max(320, Math.min(viewportWidth.value - 32, 400));
});

const sidebarMenu = computed(() => {
  try {
    const filtered = props.getFilteredSidebarItems?.();
    if (Array.isArray(filtered)) return filtered;
  } catch {
    // ignore errors
  }
  return props.sidebarItems;
});
</script>

<template>
  <v-navigation-drawer
    location="right"
    :aria-label="ui.t('mainNavigation')"
    :model-value="sidebarDrawer"
    @update:modelValue="emit('update:sidebarDrawer', $event)"
    elevation="0"
    rail-width="78"
    mobile-breakpoint="lg"
    app
    :width="isMobileDrawer ? mobileDrawerWidth : undefined"
    :temporary="isMobileDrawer"
    :scrim="isMobileDrawer"
    :rail="!isMobileDrawer && miniSidebar"
    :class="['rightSidebar', { 'sidebar-closed': !sidebarDrawer }]"
  >
    <!-- Logo -->
    <div class="pa-5">
      <component :is="logoComponent" />
    </div>

    <!-- Navigation -->
    <perfect-scrollbar class="scrollnavbar">
      <v-list class="pa-4">
        <template v-for="(item, i) in sidebarMenu" :key="i">
          <NavGroup v-if="item.header" :item="item" />
          <v-divider v-else-if="item.divider" class="my-3" />
          <NavCollapse v-else-if="item.children" :item="item" :level="0" class="leftPadding" />
          <NavItem v-else :item="item" :level="0" class="leftPadding" />
        </template>
      </v-list>

      <div v-if="sidebarDrawer" class="pa-4 text-center">
        <v-chip color="inputBorder" size="small">{{ props.version }}</v-chip>
      </div>
    </perfect-scrollbar>
  </v-navigation-drawer>
</template>

<style lang="scss" scoped src="@/components/layout/AppSidebar.scss"></style>
