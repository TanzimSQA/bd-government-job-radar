import { describe, expect, it } from 'vitest';
import { banglaToEnglishDigits, englishToBanglaDigits } from '../../src/parsers/bangla-numerals.js';
import { parseBanglaDate } from '../../src/parsers/bangla-date-parser.js';
import { parseEnglishDate } from '../../src/parsers/english-date-parser.js';
import { extractDatesFromText, parseDate } from '../../src/parsers/date-parser.js';

describe('Bangla & English Date Parsing', () => {
  it('converts Bangla numerals to English and back', () => {
    expect(banglaToEnglishDigits('১৫ জানুয়ারি ২০২৭')).toBe('15 জানুয়ারি 2027');
    expect(englishToBanglaDigits('2027')).toBe('২০২৭');
  });

  it('parses Bangla textual dates accurately while preserving raw text', () => {
    const start = parseBanglaDate('আবেদন শুরু: ১৫ জানুয়ারি ২০২৭');
    expect(start.iso).toBe('2027-01-15');
    expect(start.language).toBe('bn');
    expect(start.confidence).toBe('high');
    expect(start.raw).toContain('১৫');

    const end = parseBanglaDate('আবেদনের শেষ তারিখ: ১৫ ফেব্রুয়ারি ২০২৭');
    expect(end.iso).toBe('2027-02-15');
  });

  it('parses numeric Bangla dates', () => {
    const parsed = parseBanglaDate('২৮/০২/২০২৭');
    expect(parsed.iso).toBe('2027-02-28');
    expect(parsed.confidence).toBe('medium');
  });

  it('parses English dates across formats', () => {
    expect(parseEnglishDate('2027-02-15').iso).toBe('2027-02-15');
    expect(parseEnglishDate('15 January 2027').iso).toBe('2027-01-15');
    expect(parseEnglishDate('February 15, 2027').iso).toBe('2027-02-15');
    expect(parseEnglishDate('25/12/2026').iso).toBe('2026-12-25');
  });

  it('rejects invalid calendar dates and never guesses missing dates', () => {
    expect(parseDate('30 February 2027').iso).toBeNull();
    expect(parseDate('99/99/2027').iso).toBeNull();
    expect(parseDate('').iso).toBeNull();
    expect(parseDate('No deadline mentioned here').iso).toBeNull();
  });

  it('extracts labeled publication, start, and end dates from Bangla circular text', () => {
    const text = `
      প্রকাশের তারিখ: ১০ জানুয়ারি ২০২৭
      আবেদন শুরু: ১৫ জানুয়ারি ২০২৭
      আবেদনের শেষ তারিখ: ১৫ ফেব্রুয়ারি ২০২৭
    `;
    const fields = extractDatesFromText(text);
    expect(fields.publicationDate.iso).toBe('2027-01-10');
    expect(fields.startDate.iso).toBe('2027-01-15');
    expect(fields.endDate.iso).toBe('2027-02-15');
  });
});
