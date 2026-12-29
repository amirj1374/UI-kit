import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import AppForm from '@/components/form/AppForm.vue';
import AdaptiveFormDemo from '@/demo/AdaptiveFormDemo.vue';
import { useCustomizerStore } from '@/stores/customizer';
import { mountWithApp } from '../utils/mount';

// Core architecture of the Adaptive Form System (ADR 0001), exercised through a realistic
// three-section form whose fields carry their own rules (src/demo/AdaptiveFormDemo.vue).
type Mode = 'continuous' | 'accordion' | 'tabs' | 'stepper';

async function mountForm(props: { presentation?: Mode; beforeLeave?: (id: string) => boolean | Promise<boolean> } = {}) {
  const mounted = mountWithApp(AdaptiveFormDemo, { props, attachTo: document.body });
  await flushPromises();
  return mounted;
}

const settle = async () => {
  await flushPromises();
  await nextTick();
};
const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const type = async (wrapper: VueWrapper, id: string, value: string) => {
  await wrapper.find(`#${id}`).setValue(value);
  await settle();
};
const sectionVisible = (id: string) => (document.querySelector(`[data-section-id="${id}"]`) as HTMLElement).style.display !== 'none';
const bodyVisible = (id: string) =>
  (document.querySelector(`[data-section-id="${id}"] .app-adaptive-section__body`) as HTMLElement).style.display !== 'none';
const click = async (selector: string) => {
  (document.querySelector(selector) as HTMLElement).click();
  await settle();
};
const submit = () => click('[data-test="app-form-submit"]');

async function fillIdentity(wrapper: VueWrapper) {
  await type(wrapper, 'field-fullName', 'سارا احمدی');
  await type(wrapper, 'field-nationalCode', '0012345678');
}
async function chooseInstallments(wrapper: VueWrapper) {
  wrapper.findAllComponents({ name: 'VSelect' })[0].vm.$emit('update:modelValue', 12);
  await settle();
}
async function fillRequest(wrapper: VueWrapper) {
  await type(wrapper, 'field-amount', '2500000');
  await chooseInstallments(wrapper);
}
async function fillContact(wrapper: VueWrapper) {
  await type(wrapper, 'field-mobile', '09121234567');
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('AppForm — continuous', () => {
  it('renders every section with its heading and keeps fields consumer-owned', async () => {
    await mountForm({ presentation: 'continuous' });
    expect(['identity', 'request', 'contact'].every(sectionVisible)).toBe(true);
    expect(document.querySelectorAll('.app-adaptive-section__title')).toHaveLength(3);
    expect(document.querySelector('[role="tablist"]')).toBeNull();
  });

  it('validates all sections, blocks submit, marks invalid sections and focuses the first invalid field', async () => {
    const { wrapper } = await mountForm({ presentation: 'continuous' });
    await submit();
    expect(document.querySelector('[data-test="submitted"]')).toBeNull();
    expect(document.activeElement).toBe(input('field-fullName'));
    expect(wrapper.text()).toContain('نام و نام خانوادگی الزامی است.');
    expect(document.querySelector('[data-section-id="request"]')!.classList).toContain('app-adaptive-section--invalid');
  });

  it('submits once every field rule passes (numeric MoneyInput rules included)', async () => {
    const { wrapper } = await mountForm({ presentation: 'continuous' });
    await fillIdentity(wrapper);
    await type(wrapper, 'field-amount', '500');
    await chooseInstallments(wrapper);
    await fillContact(wrapper);
    await submit();
    expect(document.querySelector('[data-test="submitted"]')).toBeNull();
    expect(document.activeElement).toBe(input('field-amount'));
    expect(wrapper.text()).toContain('حداقل مبلغ');

    await type(wrapper, 'field-amount', '2500000');
    await submit();
    const result = JSON.parse(document.querySelector('[data-test="submitted"]')!.textContent!);
    expect(result).toMatchObject({ fullName: 'سارا احمدی', amount: 2500000, installments: 12, mobile: '09121234567' });
  });
});

describe('AppForm — tabs', () => {
  it('shows one tab panel at a time with tab semantics', async () => {
    await mountForm({ presentation: 'tabs' });
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['اطلاعات هویتی', 'مبلغ و اقساط', 'اطلاعات تماس']);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(sectionVisible('identity')).toBe(true);
    expect(sectionVisible('request')).toBe(false);
    expect(document.querySelector('[data-section-id="identity"]')!.getAttribute('role')).toBe('tabpanel');

    (tabs[2] as HTMLElement).click();
    await settle();
    expect(sectionVisible('contact')).toBe(true);
    expect(sectionVisible('identity')).toBe(false);
  });

  it('opens the tab with the first error on submit and marks only invalid tabs', async () => {
    const { wrapper } = await mountForm({ presentation: 'tabs' });
    await fillIdentity(wrapper);
    await submit();
    expect(sectionVisible('request')).toBe(true);
    expect(document.activeElement).toBe(input('field-amount'));
    const invalid = [...document.querySelectorAll('.app-form__tab--invalid')].map((tab) => tab.textContent ?? '');
    expect(invalid.some((text) => text.includes('مبلغ و اقساط'))).toBe(true);
    expect(invalid.some((text) => text.includes('اطلاعات هویتی'))).toBe(false);
  });

  it('moves between tabs with arrow keys in reading direction (RTL: ArrowLeft = next)', async () => {
    await mountForm({ presentation: 'tabs' });
    const tablist = document.querySelector('[role="tablist"]') as HTMLElement;
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await settle();
    expect(sectionVisible('request')).toBe(true);
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await settle();
    expect(sectionVisible('contact')).toBe(true);
  });
});

describe('AppForm — accordion', () => {
  it('expands the first section, toggles with aria-expanded, and opens a collapsed invalid section', async () => {
    const { wrapper } = await mountForm({ presentation: 'accordion' });
    const toggles = () => [...document.querySelectorAll('.app-adaptive-section__toggle')] as HTMLElement[];
    expect(toggles().map((toggle) => toggle.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false']);
    expect(bodyVisible('request')).toBe(false);

    await fillIdentity(wrapper);
    await submit();
    expect(bodyVisible('request')).toBe(true);
    expect(toggles()[1].getAttribute('aria-expanded')).toBe('true');
    expect(toggles()[1].closest('section')?.classList.contains('app-adaptive-section--open')).toBe(true);
    expect(document.activeElement).toBe(input('field-amount'));
  });
});

describe('AppForm — stepper', () => {
  it('blocks "next" while the current step is invalid and advances once it is valid', async () => {
    const { wrapper } = await mountForm({ presentation: 'stepper' });
    expect(document.querySelector('[data-test="app-form-submit"]')).toBeNull();
    await click('[data-test="app-form-next"]');
    expect(sectionVisible('identity')).toBe(true);
    expect(document.activeElement).toBe(input('field-fullName'));

    await fillIdentity(wrapper);
    await click('[data-test="app-form-next"]');
    expect(sectionVisible('request')).toBe(true);
    expect(document.querySelector('[aria-current="step"]')!.textContent).toContain('مبلغ و اقساط');
  });

  it('applies the same guard to direct step selection; going back is always allowed', async () => {
    const { wrapper } = await mountForm({ presentation: 'stepper' });
    const steps = () => [...document.querySelectorAll('.app-form__step')] as HTMLElement[];
    steps()[2].click();
    await settle();
    expect(sectionVisible('identity')).toBe(true);

    await fillIdentity(wrapper);
    steps()[2].click();
    await settle();
    expect(sectionVisible('request')).toBe(true); // stopped at the invalid intermediate step
    expect(steps()[0].querySelector('.app-form__step-check')).toBeTruthy();
    expect(steps()[1].querySelector('.app-form__step-check')).toBeNull();
    expect(steps()[1].getAttribute('aria-current')).toBe('step');
    expect(document.querySelector('[data-section-id="request"] .app-adaptive-section__title--hidden')).toBeTruthy();

    steps()[0].click();
    await settle();
    expect(sectionVisible('identity')).toBe(true);
  });

  it('runs the business guard on next and again on submit, whatever the mode', async () => {
    const beforeLeave = vi.fn((id: string) => id !== 'request');
    const { wrapper } = await mountForm({ presentation: 'stepper', beforeLeave });
    await fillIdentity(wrapper);
    await click('[data-test="app-form-next"]');
    await fillRequest(wrapper);
    await click('[data-test="app-form-next"]');
    expect(sectionVisible('request')).toBe(true);
    expect(beforeLeave).toHaveBeenCalledWith('request');

    // Switching to continuous must not bypass the guard on submission.
    await wrapper.setProps({ presentation: 'continuous' });
    await settle();
    await fillContact(wrapper);
    await submit();
    expect(document.querySelector('[data-test="submitted"]')).toBeNull();
  });

  it('shows submit only on the last step and submits a fully valid form', async () => {
    const { wrapper } = await mountForm({ presentation: 'stepper' });
    await fillIdentity(wrapper);
    await click('[data-test="app-form-next"]');
    await fillRequest(wrapper);
    await click('[data-test="app-form-next"]');
    expect(document.querySelector('[data-test="app-form-next"]')).toBeNull();
    await fillContact(wrapper);
    await submit();
    expect(document.querySelector('[data-test="submitted"]')).not.toBeNull();
  });
});

describe('AppForm — layout switching', () => {
  it('keeps values, the same field elements and validation messages across every mode', async () => {
    const { wrapper } = await mountForm({ presentation: 'tabs' });
    await fillIdentity(wrapper);
    await submit(); // produces errors in later sections
    const nameField = input('field-fullName');
    const amountField = input('field-amount');

    for (const mode of ['accordion', 'stepper', 'continuous', 'tabs'] as Mode[]) {
      await wrapper.setProps({ presentation: mode });
      await settle();
      expect(document.querySelector('.app-form')!.getAttribute('data-presentation')).toBe(mode);
      expect(input('field-fullName')).toBe(nameField);
      expect(input('field-amount')).toBe(amountField);
      expect(input('field-fullName').value).toBe('سارا احمدی');
      expect(wrapper.text()).toContain('مبلغ درخواستی الزامی است.');
    }
  });

  it('follows the Customizer preference globally, and a per-form prop overrides it', async () => {
    const { wrapper, pinia } = await mountForm();
    const store = useCustomizerStore(pinia);
    expect(document.querySelector('.app-form')!.getAttribute('data-presentation')).toBe('continuous');
    store.SET_FORM_PRESENTATION('tabs');
    await settle();
    expect(document.querySelector('.app-form')!.getAttribute('data-presentation')).toBe('tabs');
    await wrapper.setProps({ presentation: 'stepper' });
    await settle();
    expect(document.querySelector('.app-form')!.getAttribute('data-presentation')).toBe('stepper');
  });
});

it('serializes navigation and submit, releases the guard after exceptions', async () => {
  let finish!: () => void;
  const beforeLeave = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(true);
        })
    )
    .mockRejectedValueOnce(new Error('guard'))
    .mockResolvedValue(true);
  const { wrapper } = await mountForm({ presentation: 'stepper', beforeLeave });
  await fillIdentity(wrapper);
  const form = wrapper.getComponent(AppForm).vm;
  const first = form.next();
  await settle();
  expect(await form.next()).toBe(false);
  expect(await form.submit()).toBe(false);
  expect(beforeLeave).toHaveBeenCalledTimes(1);
  finish();
  expect(await first).toBe(true);
  await fillRequest(wrapper);
  await expect(form.next()).rejects.toThrow('guard');
  expect(await form.next()).toBe(true);
  wrapper.unmount();
});
