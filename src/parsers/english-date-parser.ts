import { ENGLISH_MONTHS } from '../config/constants.js';
import type { ParsedDate } from '../types.js';
import { cleanUnicodeText } from './bangla-numerals.js';
import { toIsoDate } from '../utils/time.js';

const MONTH_NAMES = Object.keys(ENGLISH_MONTHS).sort((a, b) => b.length - a.length);
const MONTH_PATTERN = MONTH_NAMES.join('|');

// Pattern 1: ISO "2027-02-15"
const ISO_PATTERN = /\b(\d{4})-(\d{2})-(\d{2})\b/;

// Pattern 2: "15 January 2027", "15th Jan, 2027", "15-Jan-2027"
const DMY_TEXT_PATTERN = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s,.-]+(${MONTH_PATTERN})\\.?[\\s,.-]+(\\d{4})\\b`,
  'i',
);

// Pattern 3: "January 15, 2027", "Feb 15 2027"
const MDY_TEXT_PATTERN = new RegExp(
  `\\b(${MONTH_PATTERN})\\.?[\\s,.-]+(\\d{1,2})(?:st|nd|rd|th)?[\\s,.-]+(\\d{4})\\b`,
  'i',
);

// Pattern 4: Numeric DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (standard BD format)
const DMY_NUMERIC_PATTERN = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/;

/**
 * Parse an English date string into standardized ISO YYYY-MM-DD while preserving original raw text.
 */
export function parseEnglishDate(input: string | null | undefined): ParsedDate {
  if (!input) {
    return { iso: null, raw: null, confidence: 'none', language: 'unknown' };
  }
  const cleaned = cleanUnicodeText(input);
  if (!cleaned) {
    return { iso: null, raw: null, confidence: 'none', language: 'unknown' };
  }

  // ISO format
  const isoMatch = ISO_PATTERN.exec(cleaned);
  if (isoMatch) {
    const iso = toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    if (iso) {
      return { iso, raw: isoMatch[0], confidence: 'high', language: 'en' };
    }
  }

  // Day Month Year
  const dmyText = DMY_TEXT_PATTERN.exec(cleaned);
  if (dmyText) {
    const day = Number(dmyText[1]);
    const month = ENGLISH_MONTHS[dmyText[2].toLowerCase()];
    const year = Number(dmyText[3]);
    if (month) {
      const iso = toIsoDate(year, month, day);
      if (iso) {
        return { iso, raw: dmyText[0].trim(), confidence: 'high', language: 'en' };
      }
    }
  }

  // Month Day Year
  const mdyText = MDY_TEXT_PATTERN.exec(cleaned);
  if (mdyText) {
    const month = ENGLISH_MONTHS[mdyText[1].toLowerCase()];
    const day = Number(mdyText[2]);
    const year = Number(mdyText[3]);
    if (month) {
      const iso = toIsoDate(year, month, day);
      if (iso) {
        return { iso, raw: mdyText[0].trim(), confidence: 'high', language: 'en' };
      }
    }
  }

  // Numeric DD/MM/YYYY (Bangladesh standard)
  const dmyNum = DMY_NUMERIC_PATTERN.exec(cleaned);
  if (dmyNum) {
    const day = Number(dmyNum[1]);
    const month = Number(dmyNum[2]);
    const year = Number(dmyNum[3]);
    const iso = toIsoDate(year, month, day);
    if (iso) {
      return { iso, raw: dmyNum[0].trim(), confidence: 'medium', language: 'en' };
    }
  }

  return { iso: null, raw: null, confidence: 'none', language: 'unknown' };
}
