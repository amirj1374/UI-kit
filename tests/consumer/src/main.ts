import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createRouter, createWebHistory } from 'vue-router';
import { createVuetify } from 'vuetify';
import 'vuetify/styles';
import '@amirjalili1374/ui-kit/dist/style.css';
import UiKit, { UiKitPlugin, createUiKitThemes } from '@amirjalili1374/ui-kit';
import App from './App.vue';
import { MoneyInput, ShamsiDatePicker } from '@amirjalili1374/ui-kit/inputs';
import { AppStatusBadge, AppFilePreview, type PreviewFile } from '@amirjalili1374/ui-kit/shared';
import { Loading } from '@amirjalili1374/ui-kit/loading';
import {
  MoneyInput as RootMoneyInput,
  ShamsiDatePicker as RootShamsiDatePicker,
  AppStatusBadge as RootAppStatusBadge,
  AppFilePreview as RootAppFilePreview,
  Loading as RootLoading
} from '@amirjalili1374/ui-kit';

const previews: PreviewFile[] = [];
void previews;
if (MoneyInput !== RootMoneyInput) throw new Error('Inconsistent public entry: MoneyInput');
if (ShamsiDatePicker !== RootShamsiDatePicker) throw new Error('Inconsistent public entry: ShamsiDatePicker');
if (AppStatusBadge !== RootAppStatusBadge) throw new Error('Inconsistent public entry: AppStatusBadge');
if (AppFilePreview !== RootAppFilePreview) throw new Error('Inconsistent public entry: AppFilePreview');
if (Loading !== RootLoading) throw new Error('Inconsistent public entry: Loading');

const app = createApp(App);
app.use(createPinia());
app.use(createRouter({ history: createWebHistory(), routes: [] }));
app.use(createVuetify({ theme: { defaultTheme: 'modern', themes: createUiKitThemes() } }));
void UiKit;
app.use(UiKitPlugin, { locale: 'en-US', direction: 'auto', permissions: { evaluator: (permission) => permission === 'read' } });
app.mount('#app');

// Verify the public entries can be composed without a second UI Kit context.
import { UiKitPlugin as runtimePlugin, useUiKit as runtimeContext } from '@amirjalili1374/ui-kit/runtime';
import { useUiKit, formatPrice } from '@amirjalili1374/ui-kit';
import { formatPrice as standalonePrice } from '@amirjalili1374/ui-kit/utils';
if (runtimePlugin !== UiKitPlugin || runtimeContext !== useUiKit || standalonePrice !== formatPrice) {
  throw new Error('Public entry identity mismatch');
}

// Exercise optional imports in the browser fixture without making them startup dependencies.
if (new URLSearchParams(location.search).has('verifyOptional')) {
  void import('./optional').then(async ({ verifyOptionalEntries }) => {
    await verifyOptionalEntries();
    document.documentElement.dataset.optionalEntries = 'passed';
  });
}
