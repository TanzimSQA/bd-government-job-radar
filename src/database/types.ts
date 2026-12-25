import type {
  DashboardStats,
  JobFilterOptions,
  JobRecord,
  MonitoringRunRecord,
  NotificationRecord,
  SourceHealth,
} from '../types.js';

export interface UpsertJobResult {
  action: 'inserted' | 'updated' | 'unchanged';
  job: JobRecord;
  deadlineChanged: boolean;
  previousEndDate: string | null;
}

export interface JobRepository {
  init(): Promise<void>;
  close(): Promise<void>;
  healthCheck(): Promise<{ ok: boolean; driver: string; detail?: string }>;

  upsertJob(job: JobRecord): Promise<UpsertJobResult>;
  getJobById(id: string): Promise<JobRecord | null>;
  getJobByNormalizedUrl(url: string): Promise<JobRecord | null>;
  getJobByFingerprint(fingerprint: string): Promise<JobRecord | null>;
  listJobs(options?: JobFilterOptions): Promise<JobRecord[]>;
  updateJobStatus(id: string, status: JobRecord['applicationStatus']): Promise<void>;
  countJobs(options?: JobFilterOptions): Promise<number>;

  hasNotificationBeenSent(jobId: string, type: NotificationRecord['type'], messageHash?: string): Promise<boolean>;
  recordNotification(notification: Omit<NotificationRecord, 'id'>): Promise<void>;
  getRecentNotifications(limit?: number): Promise<NotificationRecord[]>;

  upsertSourceHealth(health: SourceHealth): Promise<void>;
  listSourceHealth(): Promise<SourceHealth[]>;

  recordMonitoringRun(run: MonitoringRunRecord): Promise<void>;
  listMonitoringRuns(limit?: number): Promise<MonitoringRunRecord[]>;

  getDashboardStats(todayIso: string): Promise<DashboardStats>;
}
