<script setup lang="ts">
// Development playground only (`bun run dev`); the library entry is src/index.ts.
import { FORM_PRESENTATIONS } from './utils/customizerPreferences';
import { useCustomizerStore } from './stores/customizer';
import AdaptiveFormDemo from './demo/AdaptiveFormDemo.vue';

const customizer = useCustomizerStore();
</script>

<template>
  <v-app>
    <v-main>
      <v-container dir="rtl" class="ui-kit-dev-container">
        <h1 class="text-h5 mb-2">UI Kit Dev — Adaptive Form</h1>
        <p class="mb-4">
          Layout comes from the Customizer preference <code>formPresentation</code> (the same store setting
          <code>AppCustomizer</code> edits):
        </p>
        <div class="d-flex flex-wrap ga-2 mb-6" data-test="presentation-switch">
          <v-btn
            v-for="mode in FORM_PRESENTATIONS"
            :key="mode"
            :data-mode="mode"
            :color="customizer.formPresentation === mode ? 'primary' : undefined"
            :variant="customizer.formPresentation === mode ? 'flat' : 'outlined'"
            @click="customizer.SET_FORM_PRESENTATION(mode)"
            >{{ mode }}</v-btn
          >
        </div>
        <AdaptiveFormDemo />
      </v-container>
    </v-main>
  </v-app>
</template>

<style scoped src="@/App.css"></style>
