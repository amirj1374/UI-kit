<script setup lang="ts">
import { computed, type PropType } from 'vue';
import type { MenuItem } from '../../types/components/layout/menu';
import { IconMenu2, IconPalette } from '@tabler/icons-vue';
import AppHeaderMenu from './AppHeaderMenu.vue';
import { useUiKit } from '../../platform/uiKit';

// Accessible names follow the configured UI Kit locale (fa-IR by default).
const ui = useUiKit();

const props = defineProps({
  menuOrientation: {
    type: String,
    default: 'horizontal'
  },
  miniSidebar: {
    type: Boolean,
    default: false
  },
  userInfoLoaded: {
    type: Boolean,
    default: false
  },
  headerMenu: {
    type: Array as PropType<MenuItem[]>,
    default: () => []
  },
  // Events sent back to project
  onToggleMiniSidebar: {
    type: Function as PropType<() => void>,
    default: undefined
  },
  onToggleCustomizer: {
    type: Function as PropType<() => void>,
    default: undefined
  },
  onToggleSidebarDrawer: {
    type: Function as PropType<() => void>,
    default: undefined
  }
});

// Compute menu
const computedHeaderMenu = computed(() => {
  if (props.userInfoLoaded) return props.headerMenu;
  return props.headerMenu;
});
</script>

<template>
  <v-app-bar elevation="0" height="80" class="app-header topbar">
    <!-- MINI SIDEBAR TOGGLE (Desktop) - Only when vertical orientation -->
    <v-btn
      v-if="menuOrientation === 'vertical'"
      class="hidden-md-and-down text-secondary"
      color="lightsecondary"
      icon
      rounded="sm"
      variant="flat"
      size="small"
      :aria-label="ui.t('compactSidebar')"
      @click.stop="props.onToggleMiniSidebar && props.onToggleMiniSidebar()"
    >
      <IconMenu2 size="20" stroke-width="1.5" />
    </v-btn>

    <!-- SIDEBAR DRAWER (below lg): also in horizontal orientation, where the menubar is hidden on narrow screens -->
    <v-btn
      class="hidden-lg-and-up text-secondary ms-3"
      color="lightsecondary"
      icon
      rounded="sm"
      variant="flat"
      size="small"
      :aria-label="ui.t('navigationMenu')"
      @click.stop="props.onToggleSidebarDrawer && props.onToggleSidebarDrawer()"
    >
      <IconMenu2 size="20" stroke-width="1.5" />
    </v-btn>

    <!-- CUSTOMIZER BUTTON -->
    <v-btn
      class="text-secondary mr-2 ml-2"
      color="lightsecondary"
      icon
      rounded="sm"
      variant="flat"
      size="small"
      :aria-label="ui.t('themeCustomizer')"
      @click.stop="props.onToggleCustomizer && props.onToggleCustomizer()"
    >
      <IconPalette size="20" stroke-width="1.5" />
    </v-btn>

    <!-- MENU ITEMS -->
    <slot name="navigation" :items="computedHeaderMenu">
      <AppHeaderMenu v-if="menuOrientation === 'horizontal'" class="hidden-md-and-down" :items="computedHeaderMenu" />
    </slot>

    <v-spacer />

    <!-- NOTIFICATION SLOT -->
    <slot name="notifications">
      <v-btn
        icon
        :aria-label="ui.t('notifications')"
        class="text-secondary mx-3"
        color="lightsecondary"
        rounded="sm"
        size="small"
        variant="flat"
      >
        <v-icon size="20">mdi-bell-outline</v-icon>
      </v-btn>
    </slot>

    <!-- PROFILE SLOT -->
    <slot name="profile">
      <v-btn :aria-label="ui.t('profileSettings')" class="profileBtn text-primary" color="lightprimary" variant="flat" rounded="pill">
        <v-icon>mdi-cog</v-icon>
      </v-btn>
    </slot>
  </v-app-bar>
</template>

<style scoped lang="scss" src="@/components/layout/AppHeader.scoped.scss"></style>

<style lang="scss" src="@/components/layout/AppHeader.global.scss"></style>
