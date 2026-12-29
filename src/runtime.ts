// Plugin installation function (for Vue app.use())
import type { App } from 'vue';
import { tableClientKey, tableReadMessageKey } from './services/axiosInstance';
import DigitLimit from './directives/v-digit-limit';
import { provideUiKit } from './platform/uiKit';
import type { UiKitConfig } from './platform/types';

/**
 * Install the UI Kit library in a Vue application
 * @param app - Vue application instance
 */
export function install(app: App, options: UiKitConfig = {}) {
  provideUiKit(app, options);
  // Register directives globally
  app.directive('digit-limit', DigitLimit);
  // Note: v-permission directive contains app-specific logic and is not registered
}

export const UiKitPlugin = { install, tableClientKey, tableReadMessageKey };

// Default export for plugin usage
export default {
  install
};

export { useCustomizerStore } from './stores/customizer';
export { useUiKit, createUiKit } from './platform/uiKit';
