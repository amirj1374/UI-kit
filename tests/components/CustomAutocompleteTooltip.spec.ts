import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import CustomAutocomplete from '@/components/shared/CustomAutocomplete.vue';
import { mountWithApp } from '../utils/mount';

// The `tooltip` prop (string or per-item function) used to be declared but never rendered.
// It now uses the same VTooltip behavior and props (location/delays) as group items.
const items = [
  { title: 'Alpha', value: 'a', note: 'First option' },
  { title: 'Beta', value: 'b', note: '' }
];

async function mountOpen(props: Record<string, unknown>) {
  const { wrapper } = mountWithApp(CustomAutocomplete, {
    props: { items, modelValue: null, ...props },
    attrs: { menu: true },
    attachTo: document.body
  });
  await flushPromises();
  const tooltips = () => wrapper.findAllComponents({ name: 'VTooltip' });
  return { wrapper, tooltips };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('CustomAutocomplete tooltip prop', () => {
  it('renders no active tooltip when the prop is not set (backward compatible)', async () => {
    const { tooltips } = await mountOpen({});
    expect(tooltips().length).toBe(items.length);
    expect(tooltips().every((tooltip) => tooltip.props('disabled') === true)).toBe(true);
    expect(document.body.textContent).toContain('Alpha');
  });

  it('shows a fixed string tooltip on every item', async () => {
    const { tooltips } = await mountOpen({ tooltip: 'Select an account' });
    expect(tooltips().map((tooltip) => tooltip.props('text'))).toEqual(['Select an account', 'Select an account']);
    expect(tooltips().every((tooltip) => tooltip.props('disabled') === false)).toBe(true);
  });

  it('resolves a per-item tooltip and disables it for items without text', async () => {
    const { tooltips } = await mountOpen({ tooltip: (item: { note: string }) => item.note });
    const [alpha, beta] = tooltips();
    expect(alpha.props('text')).toBe('First option');
    expect(alpha.props('disabled')).toBe(false);
    expect(beta.props('disabled')).toBe(true);
  });

  it('passes the established location and delay props (location "start"/"end" follow RTL)', async () => {
    const { tooltips } = await mountOpen({ tooltip: 'x', tooltipLocation: 'start', tooltipOpenDelay: 150, tooltipCloseDelay: 50 });
    const tooltip = tooltips()[0];
    expect(tooltip.props('location')).toBe('start');
    expect(Number(tooltip.props('openDelay'))).toBe(150);
    expect(Number(tooltip.props('closeDelay'))).toBe(50);
  });

  it('links the item to its tooltip for assistive technology when opened', async () => {
    const { tooltips } = await mountOpen({ tooltip: 'Select an account' });
    const tooltip = tooltips()[0];
    await tooltip.setValue(true);
    await flushPromises();
    const item = document.querySelector('.v-list-item');
    const describedBy = item?.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)?.textContent).toContain('Select an account');
  });
});
