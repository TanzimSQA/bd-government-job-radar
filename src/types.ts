export type SourceCategory =
  | 'central_portal'
  | 'bpsc'
  | 'ministry'
  | 'directorate'
  | 'university'
  | 'hospital'
  | 'education'
  | 'police'
  | 'armed_forces'
  | 'bank'
  | 'teletalk'
  | 'statutory';

export type ScrapeStrategy = 'static' | 'playwright' | 'rss' | 'api';

export type ApplicationStatus =
  | 'upcoming'
  | 'open'
  | 'closing_soon'
  | 'closing_today'
  | 'expired'
  | 'unknown';

export type VerificationStatus = 'verified' | 'partial' | 'needs_review';

export type NotificationType =
  | 'new_circular'
  | 'deadline_7d'
  | 'deadline_3d'
  | 'deadline_1d'
  | 'deadline_today'
  | 'deadline_changed'
  | 'summary';

export interface SourceSelectors {
  item?: string;
  title?: string;
  link?: string;
  date?: string;
  pdf?: string;
  nextPage?: string;
}

export interface SourceConfig {
  id: string;
  name: string;
  url: string;
  category: SourceCategory;
  strategy: ScrapeStrategy;
  active: boolean;
  priority: number;
  language: 'bn' | 'en' | 'mixed';
  rateLimitMs: number;
  maxPages: number;
  selectors?: SourceSelectors;
  notes?: string;
}

export interface SourceRegistryFile {
  version: string;
  timezone: string;
  updatedAt: string;
  sources: SourceConfig[];
}

export interface SourceHealth {
  sourceId: string;
  sourceName: string;
  url: string;
  category: SourceCategory;
  strategy: ScrapeStrategy;
  active: boolean;
  lastSuccessfulCheck: string | null;
  lastAttemptedCheck: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  totalJobsDiscovered: number;
  reliabilityStatus: 'healthy' | 'degraded' | 'unavailable' | 'untested';
}

export interface ParsedDate {
  iso: string | null;
  raw: string | null;
  confidence: 'high' | 'medium' | 'none';
  language: 'bn' | 'en' | 'unknown';
}

export interface RawJobCandidate {
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  organization: string;
  title: string;
  circularTitle: string;
  circularUrl: string;
  applicationUrl: string | null;
  pdfUrl: string | null;
  rawText: string;
  rawPublicationDate: string | null;
  rawStartDate: string | null;
  rawEndDate: string | null;
  fetchedAt: string;
}

export interface JobRecord {
  id: string;
  fingerprint: string;
  normalizedUrl: string;
  sourceId: string;
  sourceWebsite: string;
  organization: string;
  jobTitle: string;
  circularTitle: string;
  publicationDate: string | null;
  publicationDateRaw: string | null;
  applicationStartDate: string | null;
  applicationStartDateRaw: string | null;
  applicationEndDate: string | null;
  applicationEndDateRaw: string | null;
  applicationStatus: ApplicationStatus;
  totalVacancies: string | null;
  educationRequirements: string | null;
  ageRequirements: string | null;
  salaryGrade: string | null;
  applicationFee: string | null;
  officialCircularUrl: string;
  applicationUrl: string | null;
  pdfUrl: string | null;
  verificationStatus: VerificationStatus;
  discoveredAt: string;
  lastUpdatedAt: string;
  lastSeenAt: string;
  previousEndDate: string | null;
  rawSnippet: string | null;
}

export interface NotificationRecord {
  id?: number;
  jobId: string;
  type: NotificationType;
  channel: 'telegram';
  status: 'pending' | 'sent' | 'failed';
  messageHash: string;
  errorMessage: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface MonitoringRunRecord {
  id: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  sourcesChecked: number;
  sourcesSucceeded: number;
  sourcesFailed: number;
  newCirculars: number;
  updatedCirculars: number;
  deadlineChanges: number;
  duplicatesSkipped: number;
  notificationsSent: number;
  notificationsFailed: number;
  status: 'completed' | 'partial' | 'failed';
  errors: string[];
}

export interface MonitoringReport extends MonitoringRunRecord {
  timezone: string;
  deadlinesApproaching: Array<{
    jobId: string;
    organization: string;
    jobTitle: string;
    applicationEndDate: string;
    daysRemaining: number;
  }>;
  sourceStatuses: Array<{
    sourceId: string;
    sourceName: string;
    ok: boolean;
    itemsFound: number;
    error?: string;
    durationMs: number;
  }>;
}

export interface JobFilterOptions {
  status?: ApplicationStatus | 'all';
  organization?: string;
  sourceId?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
  offset?: number;
  sortBy?: 'discovered_at' | 'application_end_date' | 'last_updated_at' | 'organization';
  sortDir?: 'asc' | 'desc';
}

export interface DashboardStats {
  totalCirculars: number;
  newToday: number;
  activeApplications: number;
  upcomingApplications: number;
  closingSoon: number;
  expiredApplications: number;
  monitoredSources: number;
  activeSources: number;
  lastSuccessfulRun: string | null;
  totalNotificationsSent: number;
}
