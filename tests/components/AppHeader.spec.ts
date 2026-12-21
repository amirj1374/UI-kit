import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { App } from 'vue';
import AppHeader from '@/components/layout/AppHeader.vue';
import { provideUiKit } from '@/platform/uiKit';
import { defaultMessages } from '@/platform/defaults';

const stubs = {
  VAppBar: { template: '<header><slot /></header>' },
  VBtn: { template: '<button v-bind="$attrs"><slot /></button>' },
  VMenu: { template: '<div><slot name="activator" :props="{}" /><slot /></div>' },
  VIcon: true,
  VSpacer: true
};

const labelsFor = (locale?: string) => {
  const plugins = locale ? [{ install: (app: App) => provideUiKit(app, { locale }) }] : [];
  const wrapper = mount(AppHeader, { global: { stubs, plugins } });
  return wrapper.findAll('button').map((button) => button.attributes('aria-label'));
};

describe('AppHeader', () => {
  it('in horizontal navigation: no compact-sidebar toggle; the drawer button exists only below lg', () => {
    const plugins = [{ install: (app: App) => provideUiKit(app, { locale: 'en-US' }) }];
    const wrapper = mount(AppHeader, { global: { stubs, plugins } });
    const drawer = wrapper.findAll('button').find((button) => button.attributes('aria-label') === 'Open navigation menu');
    // The horizontal menubar is hidden below lg, so narrow screens reach the menu through the drawer.
    expect(drawer?.classes()).toContain('hidden-lg-and-up');
    const labels = labelsFor('en-US');
    expect(labels).not.toContain('Toggle compact sidebar');
    expect(labels).toContain('Open notifications');
    expect(labels).toContain('Open profile settings');
    expect(labels).toContain('Open theme customizer');
  });

  it('localizes accessible names with the default (fa-IR) locale', () => {
    const fa = defaultMessages['fa-IR'];
    const labels = labelsFor();
    expect(labels).toEqual(expect.arrayContaining([fa.themeCustomizer, fa.notifications, fa.profileSettings]));
    expect(labels.some((label) => label?.startsWith('Open '))).toBe(false);
  });
});
