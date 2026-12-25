import { BANGLA_DIGITS } from '../config/constants.js';

const BANGLA_TO_EN_MAP = new Map<string, string>(
  BANGLA_DIGITS.map((digit, index) => [digit, String(index)]),
);

/**
 * Convert Bangla numerals (০-৯) to standard ASCII digits (0-9).
 */
export function banglaToEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BANGLA_TO_EN_MAP.get(ch) ?? ch);
}

/**
 * Convert ASCII digits (0-9) to Bangla numerals (০-৯).
 */
export function englishToBanglaDigits(input: string): string {
  return input.replace(/[0-9]/g, (ch) => BANGLA_DIGITS[Number(ch)] ?? ch);
}

/**
 * Normalize Unicode whitespace and Bangla zero-width characters.
 */
export function cleanUnicodeText(input: string): string {
  return input
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
