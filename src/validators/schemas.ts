import { z } from 'zod';

export const SourceCategorySchema = z.enum([
  'central_portal',
  'bpsc',
  'ministry',
  'directorate',
  'university',
  'hospital',
  'education',
  'police',
  'armed_forces',
  'bank',
  'teletalk',
  'statutory',
]);

export const ScrapeStrategySchema = z.enum(['static', 'playwright', 'rss', 'api']);

export const SourceSelectorsSchema = z.object({
  item: z.string().optional(),
  title: z.string().optional(),
  link: z.string().optional(),
  date: z.string().optional(),
  pdf: z.string().optional(),
  nextPage: z.string().optional(),
});

export const SourceConfigSchema = z.object({
  id: z.string().min(2).regex(/^[a-z0-9-]+$/),
  name: z.string().min(2),
  url: z.string().url().refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
    message: 'Only http/https URLs are permitted',
  }),
  category: SourceCategorySchema,
  strategy: ScrapeStrategySchema,
  active: z.boolean(),
  priority: z.number().int().min(1).max(5).default(3),
  language: z.enum(['bn', 'en', 'mixed']).default('mixed'),
  rateLimitMs: z.number().int().min(250).max(30000).default(1500),
  maxPages: z.number().int().min(1).max(10).default(1),
  selectors: SourceSelectorsSchema.optional(),
  notes: z.string().optional(),
});

export const SourceRegistryFileSchema = z.object({
  version: z.string(),
  timezone: z.string().default('Asia/Dhaka'),
  updatedAt: z.string(),
  sources: z.array(SourceConfigSchema).min(1),
});

export const ApplicationStatusSchema = z.enum([
  'upcoming',
  'open',
  'closing_soon',
  'closing_today',
  'expired',
  'unknown',
]);

export const JobRecordSchema = z.object({
  id: z.string().min(4),
  fingerprint: z.string().min(8),
  normalizedUrl: z.string().url(),
  sourceId: z.string().min(1),
  sourceWebsite: z.string().min(1),
  organization: z.string().min(2),
  jobTitle: z.string().min(2),
  circularTitle: z.string().min(2),
  publicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  publicationDateRaw: z.string().nullable(),
  applicationStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  applicationStartDateRaw: z.string().nullable(),
  applicationEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  applicationEndDateRaw: z.string().nullable(),
  applicationStatus: ApplicationStatusSchema,
  totalVacancies: z.string().nullable(),
  educationRequirements: z.string().nullable(),
  ageRequirements: z.string().nullable(),
  salaryGrade: z.string().nullable(),
  applicationFee: z.string().nullable(),
  officialCircularUrl: z.string().url(),
  applicationUrl: z.string().url().nullable(),
  pdfUrl: z.string().url().nullable(),
  verificationStatus: z.enum(['verified', 'partial', 'needs_review']),
  discoveredAt: z.string(),
  lastUpdatedAt: z.string(),
  lastSeenAt: z.string(),
  previousEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  rawSnippet: z.string().nullable(),
});
