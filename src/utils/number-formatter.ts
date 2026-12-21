/**
 * Formats a number with comma separators
 * @param value - The number to format
 * @param decimals - Number of decimal places (default: 0)
 * @returns Formatted number string with comma separators
 */
const INTEGER_TEXT = /^-?\d+$/;

/** Groups the digits of an exact integer representation (string or bigint) without converting to number. */
const groupExactInteger = (text: string): string => {
  const sign = text.startsWith('-') ? '-' : '';
  const digits = (sign ? text.slice(1) : text).replace(/^0+(?=\d)/, '');
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

export const formatNumberWithCommas = (value: number | string | bigint, decimals: number = 0): string => {
  if (value === null || value === undefined) return '';

  // Amounts beyond Number.MAX_SAFE_INTEGER (e.g. sent by an API as a string or bigint) cannot be
  // converted to a number without changing digits; format their exact digits instead.
  if (typeof value === 'bigint') return groupExactInteger(value.toString()) + (decimals > 0 ? `.${'0'.repeat(decimals)}` : '');
  if (typeof value === 'string' && INTEGER_TEXT.test(value.trim()) && !Number.isSafeInteger(Number(value.trim()))) {
    return groupExactInteger(value.trim()) + (decimals > 0 ? `.${'0'.repeat(decimals)}` : '');
  }

  // Convert to number if string
  const numValue = typeof value === 'string' ? parseFloat(value) : value;

  // Check if the value is a valid number
  if (isNaN(numValue)) return '';

  // Format the number with commas and specified decimal places
  return numValue.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
};

/**
 * Formats a price with comma separators and currency symbol
 * @param value - The price to format
 * @param currency - Currency symbol (default: '')
 * @param decimals - Number of decimal places (default: 0)
 * @returns Formatted price string with comma separators and currency symbol
 */
export const formatPrice = (value: number | string | bigint, currency: string = '', decimals: number = 0): string => {
  const formattedNumber = formatNumberWithCommas(value, decimals);
  return currency ? `${currency}${formattedNumber}` : formattedNumber;
};
