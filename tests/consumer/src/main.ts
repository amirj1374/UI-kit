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
import * as root from '@amirjalili1374/ui-kit';

const previews: PreviewFile[] = [];
void previews;
for (const [key, component] of Object.entries({ MoneyInput, ShamsiDatePicker, AppStatusBadge, AppFilePreview, Loading })) {
  if (component !== root[key as keyof typeof root]) throw new Error('Inconsistent public entry: ' + key);
}

const app = createApp(App);
app.use(createPinia());
app.use(createRouter({ history: createWebHistory(), routes: [] }));
app.use(createVuetify({ theme: { defaultTheme: 'modern', themes: createUiKitThemes() } }));
void UiKit;
app.use(UiKitPlugin, { locale: 'en-US', direction: 'auto', permissions: { evaluator: (permission) => permission === 'read' } });
app.mount('#app');

// Verify the public entries can be composed without a second UI Kit context.
import { UiKitPlugin as runtimePlugin, useUiKit as runtimeContext } from '@amirjalili1374/ui-kit/runtime';
import { useUiKit, UiChatShell, PdfViewer, AppStepper, formatPrice } from '@amirjalili1374/ui-kit';
import { formatPrice as standalonePrice } from '@amirjalili1374/ui-kit/utils';
if (runtimePlugin !== UiKitPlugin || runtimeContext !== useUiKit || standalonePrice !== formatPrice) {
  throw new Error('Public entry identity mismatch');
}

export async function verifyOptionalEntries() {
  const [chat, pdf, stepper] = await Promise.all([
    import('@amirjalili1374/ui-kit/chat'),
    import('@amirjalili1374/ui-kit/pdf-viewer'),
    import('@amirjalili1374/ui-kit/stepper')
  ]);
  return chat.UiChatShell === UiChatShell && pdf.PdfViewer === PdfViewer && stepper.AppStepper === AppStepper;
}
