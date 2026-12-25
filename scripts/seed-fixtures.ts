import { loadEnv } from '../src/config/env.js';
import { createRepository } from '../src/database/factory.js';
import { SourceRegistry } from '../src/sources/source-registry.js';
import { evaluateJobDeadline } from '../src/monitoring/deadline-monitor.js';
import { generateContentFingerprint } from '../src/utils/fingerprint.js';
import { normalizeUrl } from '../src/utils/url.js';
import { nowIso, getLocalDateString } from '../src/utils/time.js';
import type { JobRecord } from '../src/types.js';

/**
 * Seeds clearly marked FICTIONAL sample circulars into a local SQLite database
 * for UI/demo testing ONLY. Never used in production monitoring runs.
 */
async function seed(): Promise<void> {
  const env = loadEnv();
  const repo = createRepository(env);
  await repo.init();

  const registry = new SourceRegistry(env.SOURCES_CONFIG_PATH);
  const today = getLocalDateString();
  const ts = nowIso();

  for (const src of registry.getAll()) {
    await repo.upsertSourceHealth({
      sourceId: src.id,
      sourceName: src.name,
      url: src.url,
      category: src.category,
      strategy: src.strategy,
      active: src.active,
      lastSuccessfulCheck: null,
      lastAttemptedCheck: null,
      lastError: null,
      consecutiveFailures: 0,
      totalJobsDiscovered: 0,
      reliabilityStatus: 'untested',
    });
  }

  const demoJobs: Omit<JobRecord, 'fingerprint' | 'normalizedUrl' | 'applicationStatus'>[] = [
    {
      id: 'demo_bpsc_001',
      sourceId: 'bpsc-official',
      sourceWebsite: 'https://www.bpsc.gov.bd/',
      organization: '[DEMO] Bangladesh Public Service Commission',
      jobTitle: 'Assistant Programmer (Grade-9) — Fictional Sample',
      circularTitle: '[DEMO] BPSC Non-Cadre Assistant Programmer Recruitment Circular',
      publicationDate: '2026-12-20',
      publicationDateRaw: '20 December 2026',
      applicationStartDate: '2026-12-22',
      applicationStartDateRaw: '২২ ডিসেম্বর ২০২৬',
      applicationEndDate: '2027-01-20',
      applicationEndDateRaw: '২০ জানুয়ারি ২০২৭',
      totalVacancies: '45',
      educationRequirements: 'B.Sc in CSE / SWE / IT or equivalent',
      ageRequirements: '18 to 32 years',
      salaryGrade: 'BDT 22,000 - 53,060 (Grade-9)',
      applicationFee: 'BDT 200',
      officialCircularUrl: 'https://www.bpsc.gov.bd/demo-circular-001',
      applicationUrl: 'https://bpsc.teletalk.com.bd/',
      pdfUrl: null,
      verificationStatus: 'verified',
      discoveredAt: ts,
      lastUpdatedAt: ts,
      lastSeenAt: ts,
      previousEndDate: null,
      rawSnippet: 'Fictional sample circular for local dashboard verification only.',
    },
    {
      id: 'demo_bb_002',
      sourceId: 'bb-erecruitment',
      sourceWebsite: 'https://erecruitment.bb.org.bd/onlineapp/joblist.php',
      organization: '[DEMO] Bangladesh Bank',
      jobTitle: 'Assistant Director (General) — Fictional Sample',
      circularTitle: '[DEMO] Combined Bank Recruitment Circular',
      publicationDate: '2026-12-10',
      publicationDateRaw: '10 December 2026',
      applicationStartDate: '2026-12-12',
      applicationStartDateRaw: '12 December 2026',
      applicationEndDate: '2026-12-28',
      applicationEndDateRaw: '28 December 2026',
      totalVacancies: '120',
      educationRequirements: 'Masters degree in any discipline with good academic record',
      ageRequirements: 'Maximum 32 years',
      salaryGrade: 'BDT 22,000 - 53,060 (Grade-9)',
      applicationFee: 'BDT 200',
      officialCircularUrl: 'https://erecruitment.bb.org.bd/demo-circular-002',
      applicationUrl: 'https://erecruitment.bb.org.bd/onlineapp/joblist.php',
      pdfUrl: null,
      verificationStatus: 'verified',
      discoveredAt: ts,
      lastUpdatedAt: ts,
      lastSeenAt: ts,
      previousEndDate: null,
      rawSnippet: 'Fictional sample circular for local dashboard verification only.',
    },
  ];

  for (const j of demoJobs) {
    const norm = normalizeUrl(j.officialCircularUrl);
    const full: JobRecord = {
      ...j,
      normalizedUrl: norm,
      fingerprint: generateContentFingerprint(j.organization, j.jobTitle, norm, j.applicationEndDate),
      applicationStatus: evaluateJobDeadline(j, today).status,
    };
    await repo.upsertJob(full);
  }

  await repo.close();
  console.log('Seeded fictional demo records for local verification.');
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
