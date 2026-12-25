import { JOB_KEYWORDS_BN, JOB_KEYWORDS_EN } from '../config/constants.js';
import type { JobRecord, RawJobCandidate, VerificationStatus } from '../types.js';
import { banglaToEnglishDigits, cleanUnicodeText } from '../parsers/bangla-numerals.js';
import { extractDatesFromText, parseDate } from '../parsers/date-parser.js';
import { generateContentFingerprint, generateJobId } from '../utils/fingerprint.js';
import { normalizeUrl, isSafeHttpUrl } from '../utils/url.js';
import { nowIso } from '../utils/time.js';

export function isLikelyJobCircular(text: string, url = ''): boolean {
  const combined = `${text} ${url}`.toLowerCase();
  const hasEn = JOB_KEYWORDS_EN.some((kw) => combined.includes(kw));
  const hasBn = JOB_KEYWORDS_BN.some((kw) => text.includes(kw));
  const hasPdfJobHint = /\.pdf(\?|$)/i.test(url) && (hasEn || hasBn);
  return hasEn || hasBn || hasPdfJobHint;
}

function matchFirst(text: string, patterns: RegExp[]): string | null {
  for (const pattern of patterns) {
    const m = pattern.exec(text);
    if (m?.[1]) {
      const value = cleanUnicodeText(m[1]);
      if (value.length >= 1 && value.length <= 240) {
        return value;
      }
    }
  }
  return null;
}

export function extractVacancies(text: string): string | null {
  const raw = matchFirst(text, [
    /(?:মোট\s*পদসংখ্যা|শূন্যপদ(?:ের\s*সংখ্যা)?|পদসংখ্যা)[^:\n]{0,15}[:\-]?\s*([০-৯0-9,]+(?:\s*টি|\s*জন)?)/i,
    /(?:total\s*vacanc(?:y|ies)|no\.?\s*of\s*posts?|vacanc(?:y|ies)|posts?)[^:\n]{0,15}[:\-]?\s*(\d{1,6}(?:\s*posts?)?)/i,
    /([০-৯0-9]{1,5})\s*(?:টি\s*পদ|জন\s*(?:নিয়োগ|নিয়োগ)|vacancies|posts)/i,
  ]);
  if (!raw) return null;
  return banglaToEnglishDigits(raw).trim();
}

export function extractEducation(text: string): string | null {
  return matchFirst(text, [
    /(?:শিক্ষাগত\s*যোগ্যতা)[^:\n]{0,15}[:\-]?\s*([^\n;|]{5,180})/i,
    /(?:educational?\s*qualification|qualification|minimum\s*education)[^:\n]{0,15}[:\-]?\s*([^\n;|]{5,180})/i,
  ]);
}

export function extractAgeRequirements(text: string): string | null {
  return matchFirst(text, [
    /(?:বয়সসীমা|বয়সসীমা|বয়স|বয়স)[^:\n]{0,15}[:\-]?\s*([^\n.;|]{3,120})/i,
    /(?:age\s*limit|age\s*requirement|age)[^:\n]{0,15}[:\-]?\s*(\d{2}\s*(?:to|-|–)\s*\d{2}[^\n.;|]{0,60})/i,
  ]);
}

export function extractSalaryGrade(text: string): string | null {
  return matchFirst(text, [
    /(?:বেতন\s*স্কেল|বেতন\s*গ্রেড|বেতন|গ্রেড)[^:\n]{0,15}[:\-]?\s*([^\n;|]{3,120})/i,
    /(?:salary(?:\s*scale|\s*grade)?|pay\s*scale|pay\s*grade|grade)[^:\n]{0,15}[:\-]?\s*([^\n;|]{3,120})/i,
  ]);
}

export function extractApplicationFee(text: string): string | null {
  return matchFirst(text, [
    /(?:আবেদন\s*ফি|পরীক্ষার\s*ফি|ফি)[^:\n]{0,15}[:\-]?\s*([^\n.;|]{2,100})/i,
    /(?:application\s*fee|exam(?:ination)?\s*fee|fee)[^:\n]{0,15}[:\-]?\s*((?:bdt|tk\.?|taka|৳)?\s*\d{2,5}[^\n.;|]{0,60})/i,
  ]);
}

function determineVerificationStatus(
  circularUrl: string,
  endDate: string | null,
  startDate: string | null,
  pdfUrl: string | null,
): VerificationStatus {
  if (!isSafeHttpUrl(circularUrl, true)) return 'needs_review';
  if (endDate && (startDate || pdfUrl)) return 'verified';
  if (endDate || pdfUrl) return 'partial';
  return 'needs_review';
}

/**
 * Transform a raw scraped candidate (optionally enriched with PDF text) into a validated JobRecord.
 */
export function buildJobRecord(candidate: RawJobCandidate, pdfText = ''): JobRecord {
  // Preserve line breaks for accurate field extraction (qualification, salary, dates, etc.)
  const linePreservedText = [candidate.title, candidate.rawText, pdfText]
    .filter(Boolean)
    .join('\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\t\u00A0 ]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
  const combinedText = cleanUnicodeText(linePreservedText);
  const normalizedCircularUrl = normalizeUrl(candidate.circularUrl);

  const extractedDates = extractDatesFromText(linePreservedText);

  const explicitPub = parseDate(candidate.rawPublicationDate);
  const explicitStart = parseDate(candidate.rawStartDate);
  const explicitEnd = parseDate(candidate.rawEndDate);

  const publicationDate = explicitPub.iso ? explicitPub : extractedDates.publicationDate;
  const startDate = explicitStart.iso ? explicitStart : extractedDates.startDate;
  const endDate = explicitEnd.iso ? explicitEnd : extractedDates.endDate;

  const organization = cleanUnicodeText(candidate.organization) || candidate.sourceName;
  const jobTitle = cleanUnicodeText(candidate.title).slice(0, 220) || 'Government Job Circular';
  const circularTitle = cleanUnicodeText(candidate.circularTitle || jobTitle).slice(0, 260);

  const id = generateJobId(normalizedCircularUrl, organization, jobTitle);
  const fingerprint = generateContentFingerprint(organization, jobTitle, normalizedCircularUrl, endDate.iso);

  const timestamp = nowIso();
  const verificationStatus = determineVerificationStatus(
    candidate.circularUrl,
    endDate.iso,
    startDate.iso,
    candidate.pdfUrl,
  );

  return {
    id,
    fingerprint,
    normalizedUrl: normalizedCircularUrl,
    sourceId: candidate.sourceId,
    sourceWebsite: candidate.sourceUrl,
    organization,
    jobTitle,
    circularTitle,
    publicationDate: publicationDate.iso,
    publicationDateRaw: publicationDate.raw ?? candidate.rawPublicationDate ?? null,
    applicationStartDate: startDate.iso,
    applicationStartDateRaw: startDate.raw ?? candidate.rawStartDate ?? null,
    applicationEndDate: endDate.iso,
    applicationEndDateRaw: endDate.raw ?? candidate.rawEndDate ?? null,
    applicationStatus: 'unknown',
    totalVacancies: extractVacancies(linePreservedText),
    educationRequirements: extractEducation(linePreservedText),
    ageRequirements: extractAgeRequirements(linePreservedText),
    salaryGrade: extractSalaryGrade(linePreservedText),
    applicationFee: extractApplicationFee(linePreservedText),
    officialCircularUrl: candidate.circularUrl,
    applicationUrl: candidate.applicationUrl,
    pdfUrl: candidate.pdfUrl,
    verificationStatus,
    discoveredAt: timestamp,
    lastUpdatedAt: timestamp,
    lastSeenAt: timestamp,
    previousEndDate: null,
    rawSnippet: combinedText.slice(0, 600) || null,
  };
}
