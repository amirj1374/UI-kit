import { NationalCodeValidator } from '@/utils/NationalCodeValidator';

export type NationalCodeCustomerType = 'Real' | 'Legal';

/** Default message for an invalid national code (Persian, matches the legacy rule). */
export const NATIONAL_CODE_INVALID_MESSAGE = 'کد ملی نامعتبر است';

/** A field rule in Vuetify's native format: `true` when valid, otherwise the error message. */
export type NationalCodeFieldRule = (value: unknown) => true | string;

const normalizeDigits = (value: string): string =>
  value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));

/**
 * Creates a national-code field rule for Vuetify `:rules` (or any validator that
 * expects `true | message`).
 *
 * - Real: 10 digits with checksum. Legal: 11 digits, excluding repeated-digit codes.
 * - Empty values (null, undefined, whitespace) are accepted so the rule composes
 *   with a separate `required` rule.
 * - Surrounding whitespace is ignored and Persian/Arabic-Indic digits are accepted.
 *
 * @example
 * <v-text-field v-model="code" :rules="[required, createNationalCodeRule('Real')]" />
 */
export function createNationalCodeRule(
  customerType: NationalCodeCustomerType = 'Real',
  message: string = NATIONAL_CODE_INVALID_MESSAGE
): NationalCodeFieldRule {
  return (value: unknown) => {
    if (value === null || value === undefined) return true;
    const text = normalizeDigits(String(value).trim());
    if (text === '') return true;
    return NationalCodeValidator.isValid(text, customerType) || message;
  };
}

/**
 * @deprecated Returns `false` for a VALID code, which Vuetify (and vee-validate)
 * treat as a failure, and its `(code, customerType)` signature does not fit a rule
 * slot. Use `createNationalCodeRule(customerType)` instead. Behaviour is kept
 * unchanged for backward compatibility and will be removed in the next major.
 */
export function nationalCodeRule(nationalCode: string, customerType: 'Real' | 'Legal'): string | false {
  if (!NationalCodeValidator.isValid(nationalCode, customerType)) return 'کد ملی نامعتبر است';
  return false;
}
