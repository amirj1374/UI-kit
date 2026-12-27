import { describe, expect, it } from 'vitest';
import {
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
