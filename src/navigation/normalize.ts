/**
 * Text normalization for navigation search: makes Persian, Arabic and Latin spellings and digits
 * compare equal, so "كارت" (Arabic kaf) finds "کارت" and "۱۲" / "١٢" find "12".
 */
const CHARACTER_MAP: Record<string, string> = {
  // Arabic letters → Persian
  ي: 'ی',
  ى: 'ی',
  ئ: 'ی',
  ك: 'ک',
  ة: 'ه',
  ۀ: 'ه',
  أ: 'ا',
  إ: 'ا',
  ٱ: 'ا',
  آ: 'ا',
  ؤ: 'و'
};

// Arabic diacritics (tashkeel), tatweel and superscript alef.
const DIACRITICS = new RegExp('[\u064B-\u065F\u0670\u0640]', 'g');
const PERSIAN_DIGITS = /[۰-۹]/g;
const ARABIC_DIGITS = /[٠-٩]/g;
// Zero-width non-joiner / joiner and other format characters become a plain space.
const ZERO_WIDTH = new RegExp('[\u200B-\u200F\u202A-\u202E\u2066-\u2069]', 'g');

export function normalizeSearchText(value: string): string {
  return value
    .replace(DIACRITICS, '')
    .replace(PERSIAN_DIGITS, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[يىئكةۀأإٱآؤ]/g, (character) => CHARACTER_MAP[character] ?? character)
    .replace(ZERO_WIDTH, ' ')
    .toLowerCase()
    .replace(/[\s\-_/\\.,،:;]+/g, ' ')
    .trim();
}

export function tokenize(value: string): string[] {
  const normalized = normalizeSearchText(value);
  return normalized ? normalized.split(' ') : [];
}
