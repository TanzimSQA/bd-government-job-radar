import { BANGLA_MONTHS } from '../config/constants.js';
import type { ParsedDate } from '../types.js';
import { banglaToEnglishDigits, cleanUnicodeText } from './bangla-numerals.js';
import { toIsoDate } from '../utils/time.js';

const BANGLA_MONTH_NAMES = Object.keys(BANGLA_MONTHS).sort((a, b) => b.length - a.length);
const MONTH_PATTERN = BANGLA_MONTH_NAMES.join('|');

// Pattern 1: "১৫ জানুয়ারি ২০২৭" or "15 জানুয়ারি, 2027"
const BN_DAY_MONTH_YEAR = new RegExp(
  `([০-৯0-9]{1,2})\\s*(?:তারিখ|ইং|শে|ই|লা|রা|ঠা|ই)?\\s*[-/.,]?\\s*(${MONTH_PATTERN})\\s*[-/.,]?\\s*([০-৯0-9]{4})`,
  'i',
);

// Pattern 2: Numeric Bangla date "১৫/০১/২০২৭" or "১৫-০১-২০২৭" or "১৫.০১.২০২৭"
const BN_NUMERIC_DMY = /([০-৯]{1,2})[./-]([০-৯]{1,2})[./-]([০-৯]{2,4})/;

/**
 * Parse a Bangla date string into standardized ISO YYYY-MM-DD while preserving original raw text.
 */
export function parseBanglaDate(input: string | null | undefined): ParsedDate {
  if (!input) {
    return { iso: null, raw: null, confidence: 'none', language: 'unknown' };
  }
  const cleaned = cleanUnicodeText(input);
  if (!cleaned) {
    return { iso: null, raw: null, confidence: 'none', language: 'unknown' };
  }

  // Try textual Bangla month first (high confidence)
  const textMatch = BN_DAY_MONTH_YEAR.exec(cleaned);
  if (textMatch) {
    const rawMatched = textMatch[0].trim();
    const day = Number(banglaToEnglishDigits(textMatch[1]));
    const monthName = textMatch[2];
    const month = BANGLA_MONTHS[monthName];
    const year = Number(banglaToEnglishDigits(textMatch[3]));
    if (month) {
      const iso = toIsoDate(year, month, day);
      if (iso) {
        return { iso, raw: rawMatched, confidence: 'high', language: 'bn' };
      }
    }
  }

  // Try numeric Bangla DD/MM/YYYY
  const numMatch = BN_NUMERIC_DMY.exec(cleaned);
  if (numMatch) {
    const rawMatched = numMatch[0].trim();
    const day = Number(banglaToEnglishDigits(numMatch[1]));
    const month = Number(banglaToEnglishDigits(numMatch[2]));
    const year = Number(banglaToEnglishDigits(numMatch[3]));
    const iso = toIsoDate(year, month, day);
    if (iso) {
      return { iso, raw: rawMatched, confidence: 'medium', language: 'bn' };
    }
  }

  return { iso: null, raw: null, confidence: 'none', language: 'unknown' };
}
