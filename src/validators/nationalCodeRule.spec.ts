import { describe, it, expect } from 'vitest';
import { createNationalCodeRule, nationalCodeRule, NATIONAL_CODE_INVALID_MESSAGE } from './nationalCodeRule';

// Legacy contract (deprecated): kept unchanged so existing consumers do not break.
describe('nationalCodeRule (deprecated legacy contract)', () => {
  it('returns false (no error) for a valid Real code', () => {
    expect(nationalCodeRule('0013542419', 'Real')).toBe(false);
  });

  it('returns an error message for an invalid Real code', () => {
    expect(nationalCodeRule('0013542418', 'Real')).toBe('کد ملی نامعتبر است');
  });

  it('returns false (no error) for a valid Legal code', () => {
    expect(nationalCodeRule('12345678901', 'Legal')).toBe(false);
  });

  it('returns an error message for an invalid Legal code', () => {
    expect(nationalCodeRule('00000000000', 'Legal')).toBe('کد ملی نامعتبر است');
  });
});

describe('createNationalCodeRule (Vuetify rule format: true | message)', () => {
  it('returns true for valid Real and Legal codes', () => {
    expect(createNationalCodeRule()('0013542419')).toBe(true);
    expect(createNationalCodeRule('Real')('0084575948')).toBe(true);
    expect(createNationalCodeRule('Legal')('12345678901')).toBe(true);
  });

  it('returns the message for invalid codes', () => {
    expect(createNationalCodeRule('Real')('0013542418')).toBe(NATIONAL_CODE_INVALID_MESSAGE);
    expect(createNationalCodeRule('Real')('1111111111')).toBe(NATIONAL_CODE_INVALID_MESSAGE);
    expect(createNationalCodeRule('Real')('123')).toBe(NATIONAL_CODE_INVALID_MESSAGE);
    expect(createNationalCodeRule('Legal')('00000000000')).toBe(NATIONAL_CODE_INVALID_MESSAGE);
    expect(createNationalCodeRule('Legal')('0013542419')).toBe(NATIONAL_CODE_INVALID_MESSAGE);
  });

  it('never returns false, so a valid value is never treated as an error', () => {
    for (const value of ['0013542419', '0013542418', '', null, undefined, 'abc']) {
      expect(createNationalCodeRule()(value)).not.toBe(false);
    }
  });

  it('accepts empty values so it composes with a separate required rule', () => {
    const rule = createNationalCodeRule();
    expect(rule('')).toBe(true);
    expect(rule('   ')).toBe(true);
    expect(rule(null)).toBe(true);
    expect(rule(undefined)).toBe(true);
  });

  it('normalizes Persian/Arabic-Indic digits and surrounding whitespace', () => {
    const rule = createNationalCodeRule('Real');
    expect(rule('۰۰۱۳۵۴۲۴۱۹')).toBe(true);
    expect(rule('٠٠١٣٥٤٢٤١٩')).toBe(true);
    expect(rule(' 0013542419 ')).toBe(true);
    expect(rule('۰۰۱۳۵۴۲۴۱۸')).toBe(NATIONAL_CODE_INVALID_MESSAGE);
  });

  it('accepts numeric input', () => {
    expect(createNationalCodeRule('Legal')(12345678901)).toBe(true);
  });

  it('supports a consumer-provided message', () => {
    expect(createNationalCodeRule('Real', 'Invalid code')('0013542418')).toBe('Invalid code');
  });
});
