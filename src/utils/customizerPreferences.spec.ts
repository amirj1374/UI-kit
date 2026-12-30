import { createPinia } from 'pinia';
import { useCustomizerStore } from '../stores/customizer';
import { describe, expect, it } from 'vitest';
import {
  SURFACE_STYLES,
  customizerPreferenceDefaults,
  parseCustomizerPreferences,
  serializeCustomizerPreferences,
  type CustomizerPreferences
} from './customizerPreferences';

describe('customizer preference payload', () => {
  it('serializes and restores the versioned UI Kit payload', () => {
    const value = serializeCustomizerPreferences({
      ...customizerPreferenceDefaults,
      contentWidth: 'compact',
      surfaceStyle: 'premium-executive'
    });

    expect(typeof value).toBe('string');
    expect(parseCustomizerPreferences(value)).toMatchObject({
      version: 1,
      contentWidth: 'compact',
      surfaceStyle: 'premium-executive'
    });
  });

  it('reads legacy objects and fails safely for malformed strings', () => {
    expect(parseCustomizerPreferences({ actTheme: 'ModernTheme', menuOrientation: 'horizontal' })).toMatchObject({
      actTheme: 'ModernTheme',
      menuOrientation: 'horizontal'
    });
    expect(parseCustomizerPreferences('{invalid}')).toEqual(customizerPreferenceDefaults);
  });

  it('accepts and serializes the previous public preferences shape', () => {
    const { formPresentation, ...legacy } = customizerPreferenceDefaults;
    expect(formPresentation).toBe('continuous');
    const preferences: CustomizerPreferences = legacy;
    expect(parseCustomizerPreferences(serializeCustomizerPreferences(preferences)).formPresentation).toBe('continuous');
  });

  it('round-trips the form presentation and defaults older payloads to continuous', () => {
    const value = serializeCustomizerPreferences({ ...customizerPreferenceDefaults, formPresentation: 'stepper' });
    expect(parseCustomizerPreferences(value).formPresentation).toBe('stepper');
    expect(parseCustomizerPreferences({ actTheme: 'ModernTheme' }).formPresentation).toBe('continuous');
    expect(parseCustomizerPreferences({ formPresentation: 'carousel' }).formPresentation).toBe('continuous');
  });
});

describe('surface selection', () => {
  it.each(SURFACE_STYLES)('restores %s without changing form or density', (surfaceStyle) => {
    const store = useCustomizerStore(createPinia());
    store.SET_SURFACE_STYLE(surfaceStyle);
    expect(store.surfaceStyle).toBe(surfaceStyle);
    const payload = serializeCustomizerPreferences({
      ...customizerPreferenceDefaults,
      surfaceStyle,
      formPresentation: 'tabs',
      uiDensity: 'compact'
    });
    store.LOAD_PREFERENCES(payload);
    expect(store).toMatchObject({ surfaceStyle, formPresentation: 'tabs', uiDensity: 'compact' });
  });
  it('keeps the existing fallback for an unknown style', () => {
    const store = useCustomizerStore(createPinia());
    store.SET_SURFACE_STYLE('invalid');
    expect(store.surfaceStyle).toBe('elevated');
  });
});
