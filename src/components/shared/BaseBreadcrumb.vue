<script setup lang="ts">
import { IconArrowBadgeLeft, IconHome } from '@tabler/icons-vue';
import type { PropType } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import { useUiKit } from '../../platform/uiKit';

type Breadcrumb = {
  title: string;
  disabled?: boolean;
  href?: string;
  to?: RouteLocationRaw;
};
const props = defineProps({
  title: String,
  breadcrumbs: Array as PropType<Breadcrumb[]>,
  icon: String
});
const ui = useUiKit();
</script>

// ===============================|| Theme Breadcrumb ||=============================== //
<template>
  <v-row class="page-breadcrumb mb-1 mt-1" :dir="ui.direction.value">
    <v-col cols="12" md="12">
      <v-card variant="flat" class="app-breadcrumb-card px-4 py-3">
        <v-row no-gutters class="align-center">
          <v-col md="5">
            <h3 class="text-h3">{{ props.title }}</h3>
          </v-col>

          <v-col md="7" sm="12" cols="12">
            <v-breadcrumbs :items="props.breadcrumbs" class="text-h5 justify-md-end pa-1">
              <template v-slot:divider>
                <div class="d-flex align-center gap-2">
                  <IconArrowBadgeLeft stroke="{2}" />
                </div>
              </template>
              <template v-slot:prepend>
                <IconHome size="16" class="text-secondary ml-2" />
                <div class="d-flex align-center gap-2">
                  <IconArrowBadgeLeft stroke="{2}" />
                </div>
              </template>
            </v-breadcrumbs>
          </v-col>
        </v-row>
      </v-card>
    </v-col>
  </v-row>
</template>

<style lang="scss">
.page-breadcrumb {
  .app-breadcrumb-card {
    border-radius: var(--ui-shell-radius, 8px);
  }

  .v-toolbar {
    background: transparent;
  }
}
</style>
