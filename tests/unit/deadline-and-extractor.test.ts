import { describe, expect, it } from 'vitest';
import { evaluateJobDeadline } from '../../src/monitoring/deadline-monitor.js';
import { buildJobRecord, isLikelyJobCircular } from '../../src/extractors/job-extractor.js';
import { isSafeHttpUrl, normalizeUrl } from '../../src/utils/url.js';

describe('Deadline Monitoring & Extraction', () => {
  it('classifies upcoming, open, closing_soon, closing_today, expired, and unknown accurately', () => {
    const ref = '2026-12-25';
    expect(evaluateJobDeadline({ applicationStartDate: '2026-12-28', applicationEndDate: '2027-01-20' }, ref).status).toBe('upcoming');
    expect(evaluateJobDeadline({ applicationStartDate: '2026-12-20', applicationEndDate: '2027-01-10' }, ref).status).toBe('open');

    const d7 = evaluateJobDeadline({ applicationStartDate: '2026-12-01', applicationEndDate: '2027-01-01' }, ref);
    expect(d7.status).toBe('closing_soon');
    expect(d7.daysRemaining).toBe(7);
    expect(d7.reminderType).toBe('deadline_7d');

    const d3 = evaluateJobDeadline({ applicationStartDate: '2026-12-01', applicationEndDate: '2026-12-28' }, ref);
    expect(d3.reminderType).toBe('deadline_3d');

    const d1 = evaluateJobDeadline({ applicationStartDate: '2026-12-01', applicationEndDate: '2026-12-26' }, ref);
    expect(d1.reminderType).toBe('deadline_1d');

    const d0 = evaluateJobDeadline({ applicationStartDate: '2026-12-01', applicationEndDate: '2026-12-25' }, ref);
    expect(d0.status).toBe('closing_today');
    expect(d0.reminderType).toBe('deadline_today');

    const exp = evaluateJobDeadline({ applicationStartDate: '2026-11-01', applicationEndDate: '2026-12-20' }, ref);
    expect(exp.status).toBe('expired');
    expect(exp.isExpired).toBe(true);

    expect(evaluateJobDeadline({ applicationStartDate: null, applicationEndDate: null }, ref).status).toBe('unknown');
  });

  it('extracts structured metadata from fictional Bangla/English circular text', () => {
    const record = buildJobRecord({
      sourceId: 'test-src',
      sourceName: 'Test Directorate',
      sourceUrl: 'https://example.gov.bd/',
      organization: '[FICTIONAL] Directorate of Testing',
      title: 'Assistant Programmer Recruitment Circular',
      circularTitle: 'Assistant Programmer Recruitment Circular 2027',
      circularUrl: 'https://example.gov.bd/jobs/assistant-programmer?utm_source=test',
      applicationUrl: 'https://example.teletalk.com.bd/',
      pdfUrl: 'https://example.gov.bd/jobs/ap.pdf',
      rawText: `
        Total Vacancies: 15
        Educational Qualification: B.Sc in CSE or equivalent
        Age Limit: 18 to 32 years
        Salary Scale: BDT 22,000 - 53,060 (Grade-9)
        Application Fee: BDT 200
        Application starts: 15 January 2027
        Application Deadline: 15 February 2027
      `,
      rawPublicationDate: null,
      rawStartDate: null,
      rawEndDate: null,
      fetchedAt: '2026-12-25T09:00:00.000Z',
    });

    expect(record.applicationStartDate).toBe('2027-01-15');
    expect(record.applicationEndDate).toBe('2027-02-15');
    expect(record.totalVacancies).toBe('15');
    expect(record.educationRequirements).toContain('B.Sc in CSE');
    expect(record.ageRequirements).toContain('18 to 32');
    expect(record.salaryGrade).toContain('22,000');
    expect(record.applicationFee).toContain('200');
    expect(record.normalizedUrl).toBe('https://example.gov.bd/jobs/assistant-programmer');
    expect(record.verificationStatus).toBe('verified');
  });

  it('detects job keywords in Bangla and English and blocks unsafe URLs', () => {
    expect(isLikelyJobCircular('নিয়োগ বিজ্ঞপ্তি ২০২৭')).toBe(true);
    expect(isLikelyJobCircular('Official Job Circular 2027')).toBe(true);
    expect(isLikelyJobCircular('Holiday calendar notice')).toBe(false);
    expect(isSafeHttpUrl('https://www.bpsc.gov.bd/')).toBe(true);
    expect(isSafeHttpUrl('http://127.0.0.1:8080/admin')).toBe(false);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(normalizeUrl('https://Example.GOV.BD/jobs/?b=2&utm_source=fb&a=1#top')).toBe(
      'https://example.gov.bd/jobs?a=1&b=2',
    );
  });
});
