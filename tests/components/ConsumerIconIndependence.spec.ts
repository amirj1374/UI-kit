import { afterEach, describe, expect, it, vi } from 'vitest';
import AppNotificationCenter from '@/components/shared/AppNotificationCenter.vue';
import AppFilePreview from '@/components/shared/AppFilePreview.vue';
import UiReadonlyField from '@/components/shared/UiReadonlyField.vue';
import { mountWithApp } from '../utils/mount';

// Library components must render with ANY consumer Vuetify setup. They may only use
// Vuetify's built-in icon aliases or explicit @mdi/js paths, never consumer-defined
// aliases such as `$bell` / `$copy` (a consumer without them renders blank buttons).
const aliasWarnings = (warn: ReturnType<typeof vi.spyOn>) =>
  warn.mock.calls.map((call) => call.join(' ')).filter((message) => message.includes('Could not find aliased icon'));

afterEach(() => vi.restoreAllMocks());

describe('UI Kit components do not depend on consumer icon aliases', () => {
  it('AppNotificationCenter renders a labelled bell button', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { wrapper } = mountWithApp(AppNotificationCenter, {
      props: { modelValue: false, notifications: [{ id: 1, title: 'A' }] }
    });
    const button = wrapper.get('button');
    expect(button.attributes('aria-label')).toBeTruthy();
    expect(button.find('svg path').exists()).toBe(true);
    expect(aliasWarnings(warn)).toEqual([]);
  });

  it('AppFilePreview renders labelled download/remove buttons', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { wrapper } = mountWithApp(AppFilePreview, {
      props: { files: [{ id: 1, name: 'report.pdf' }], downloadable: true, removable: true }
    });
    const labels = wrapper.findAll('button').map((button) => button.attributes('aria-label'));
    expect(labels).toHaveLength(2);
    expect(labels.every((label) => label?.includes('report.pdf'))).toBe(true);
    expect(aliasWarnings(warn)).toEqual([]);
  });

  it('UiReadonlyField renders the copy button icon', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { wrapper } = mountWithApp(UiReadonlyField, { props: { label: 'Code', value: '123', copyable: true } });
    expect(wrapper.get('button').find('svg path').exists()).toBe(true);
    expect(aliasWarnings(warn)).toEqual([]);
  });
});
