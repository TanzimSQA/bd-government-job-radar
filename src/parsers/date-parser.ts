import type { ParsedDate } from '../types.js';
import { parseBanglaDate } from './bangla-date-parser.js';
import { parseEnglishDate } from './english-date-parser.js';

/**
 * Unified Bangla + English date parser. Never guesses missing or invalid dates.
 */
export function parseDate(input: string | null | undefined): ParsedDate {
  if (!input || !input.trim()) {
    return { iso: null, raw: null, confidence: 'none', language: 'unknown' };
  }

  const bnResult = parseBanglaDate(input);
  if (bnResult.iso) return bnResult;

  const enResult = parseEnglishDate(input);
  if (enResult.iso) return enResult;

  return { iso: null, raw: null, confidence: 'none', language: 'unknown' };
}

export interface ExtractedDateFields {
  publicationDate: ParsedDate;
  startDate: ParsedDate;
  endDate: ParsedDate;
}

const START_LABELS = [
  /(?:আবেদন\s*(?:শুরু|শুরুর\s*তারিখ|গ্রহণের\s*শুরু|প্রারম্ভিক\s*তারিখ|দাখিল\s*শুরু)[^:\n]{0,20}[:\-]?\s*)([^\n.;|]{4,60})/i,
  /(?:application\s*(?:starts?|start\s*date|opening\s*date|begins?|commences?)[^:\n]{0,20}[:\-]?\s*)([^\n.;|]{4,60})/i,
  /(?:start(?:ing)?\s*date[^:\n]{0,15}[:\-]?\s*)([^\n.;|]{4,60})/i,
  /(?:from)\s+([০-৯0-9]{1,2}\s*[\p{L}\/-]+\s*[০-৯0-9]{4})/iu,
];

const END_LABELS = [
  /(?:আবেদন(?:ের)?\s*(?:শেষ\s*তারিখ|শেষ\s*সময়|শেষ\s*সময়|সমাপ্তি|গ্রহণের\s*শেষ|জমার\s*শেষ)[^:\n]{0,20}[:\-]?\s*)([^\n.;|]{4,60})/i,
  /(?:(?:application\s*)?(?:deadline|last\s*date(?:\s*of\s*application)?|closing\s*date|ends?|expires?)[^:\n]{0,20}[:\-]?\s*)([^\n.;|]{4,60})/i,
  /(?:শেষ\s*তারিখ[^:\n]{0,15}[:\-]?\s*)([^\n.;|]{4,60})/i,
];

const PUB_LABELS = [
  /(?:প্রকাশ(?:ের)?\s*তারিখ|বিজ্ঞপ্তির\s*তারিখ|তারিখ)[^:\n]{0,15}[:\-]?\s*([^\n.;|]{4,60})/i,
  /(?:published(?:\s*on|\s*date)?|publication\s*date|issue\s*date)[^:\n]{0,15}[:\-]?\s*([^\n.;|]{4,60})/i,
];

const EMPTY_DATE: ParsedDate = { iso: null, raw: null, confidence: 'none', language: 'unknown' };

function matchLabeledDate(text: string, patterns: RegExp[]): ParsedDate {
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match?.[1]) {
      const parsed = parseDate(match[1]);
      if (parsed.iso) return parsed;
    }
  }
  return EMPTY_DATE;
}

/**
 * Extract publication, application start, and application end dates from freeform Bangla/English text.
 */
export function extractDatesFromText(text: string): ExtractedDateFields {
  if (!text) {
    return {
      publicationDate: EMPTY_DATE,
      startDate: EMPTY_DATE,
      endDate: EMPTY_DATE,
    };
  }
  return {
    publicationDate: matchLabeledDate(text, PUB_LABELS),
    startDate: matchLabeledDate(text, START_LABELS),
    endDate: matchLabeledDate(text, END_LABELS),
  };
}
