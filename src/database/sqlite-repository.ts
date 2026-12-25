import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  DashboardStats,
  JobFilterOptions,
  JobRecord,
  MonitoringRunRecord,
  NotificationRecord,
  SourceHealth,
} from '../types.js';
import { SQLITE_MIGRATION_V1 } from './migrations.js';
import type { JobRepository, UpsertJobResult } from './types.js';
import { nowIso } from '../utils/time.js';

type SqlRow = Record<string, unknown>;

function mapJobRow(row: SqlRow): JobRecord {
  return {
    id: String(row.id),
    fingerprint: String(row.fingerprint),
    normalizedUrl: String(row.normalized_url),
    sourceId: String(row.source_id),
    sourceWebsite: String(row.source_website),
    organization: String(row.organization),
    jobTitle: String(row.job_title),
    circularTitle: String(row.circular_title),
    publicationDate: (row.publication_date as string | null) ?? null,
    publicationDateRaw: (row.publication_date_raw as string | null) ?? null,
    applicationStartDate: (row.application_start_date as string | null) ?? null,
    applicationStartDateRaw: (row.application_start_date_raw as string | null) ?? null,
    applicationEndDate: (row.application_end_date as string | null) ?? null,
    applicationEndDateRaw: (row.application_end_date_raw as string | null) ?? null,
    applicationStatus: row.application_status as JobRecord['applicationStatus'],
    totalVacancies: (row.total_vacancies as string | null) ?? null,
    educationRequirements: (row.education_requirements as string | null) ?? null,
    ageRequirements: (row.age_requirements as string | null) ?? null,
    salaryGrade: (row.salary_grade as string | null) ?? null,
    applicationFee: (row.application_fee as string | null) ?? null,
    officialCircularUrl: String(row.official_circular_url),
    applicationUrl: (row.application_url as string | null) ?? null,
    pdfUrl: (row.pdf_url as string | null) ?? null,
    verificationStatus: row.verification_status as JobRecord['verificationStatus'],
    discoveredAt: String(row.discovered_at),
    lastUpdatedAt: String(row.last_updated_at),
    lastSeenAt: String(row.last_seen_at),
    previousEndDate: (row.previous_end_date as string | null) ?? null,
    rawSnippet: (row.raw_snippet as string | null) ?? null,
  };
}

export class SqliteJobRepository implements JobRepository {
  private readonly dbPath: string;
  private db: DatabaseSync | null = null;

  constructor(dbPath = './data/jobs.sqlite') {
    this.dbPath = dbPath === ':memory:' ? ':memory:' : path.resolve(dbPath);
  }

  private getDb(): DatabaseSync {
    if (!this.db) {
      throw new Error('SQLite database not initialized. Call init() first.');
    }
    return this.db;
  }

  async init(): Promise<void> {
    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(this.dbPath);
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(SQLITE_MIGRATION_V1);

    const existing = this.db
      .prepare('SELECT version FROM schema_migrations WHERE version = 1')
      .get();
    if (!existing) {
      this.db
        .prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run(1, nowIso());
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  async healthCheck(): Promise<{ ok: boolean; driver: string; detail?: string }> {
    try {
      const row = this.getDb().prepare('SELECT COUNT(*) as cnt FROM jobs').get() as { cnt: number };
      return { ok: true, driver: 'sqlite', detail: `jobs=${row.cnt}, path=${this.dbPath}` };
    } catch (err) {
      return {
        ok: false,
        driver: 'sqlite',
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async getJobById(id: string): Promise<JobRecord | null> {
    const row = this.getDb().prepare('SELECT * FROM jobs WHERE id = ?').get(id) as SqlRow | undefined;
    return row ? mapJobRow(row) : null;
  }

  async getJobByNormalizedUrl(url: string): Promise<JobRecord | null> {
    const row = this.getDb()
      .prepare('SELECT * FROM jobs WHERE normalized_url = ?')
      .get(url) as SqlRow | undefined;
    return row ? mapJobRow(row) : null;
  }

  async getJobByFingerprint(fingerprint: string): Promise<JobRecord | null> {
    const row = this.getDb()
      .prepare('SELECT * FROM jobs WHERE fingerprint = ?')
      .get(fingerprint) as SqlRow | undefined;
    return row ? mapJobRow(row) : null;
  }

  async upsertJob(job: JobRecord): Promise<UpsertJobResult> {
    const db = this.getDb();
    const existing =
      (await this.getJobByNormalizedUrl(job.normalizedUrl)) ??
      (await this.getJobByFingerprint(job.fingerprint));

    const ts = nowIso();

    if (!existing) {
      db.prepare(`
        INSERT INTO jobs (
          id, fingerprint, normalized_url, source_id, source_website, organization,
          job_title, circular_title, publication_date, publication_date_raw,
          application_start_date, application_start_date_raw, application_end_date,
          application_end_date_raw, application_status, total_vacancies,
          education_requirements, age_requirements, salary_grade, application_fee,
          official_circular_url, application_url, pdf_url, verification_status,
          discovered_at, last_updated_at, last_seen_at, previous_end_date, raw_snippet
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        job.id,
        job.fingerprint,
        job.normalizedUrl,
        job.sourceId,
        job.sourceWebsite,
        job.organization,
        job.jobTitle,
        job.circularTitle,
        job.publicationDate,
        job.publicationDateRaw,
        job.applicationStartDate,
        job.applicationStartDateRaw,
        job.applicationEndDate,
        job.applicationEndDateRaw,
        job.applicationStatus,
        job.totalVacancies,
        job.educationRequirements,
        job.ageRequirements,
        job.salaryGrade,
        job.applicationFee,
        job.officialCircularUrl,
        job.applicationUrl,
        job.pdfUrl,
        job.verificationStatus,
        job.discoveredAt || ts,
        ts,
        ts,
        null,
        job.rawSnippet,
      );

      db.prepare(`
        INSERT INTO job_history (job_id, change_type, old_end_date, new_end_date, changed_at, snapshot_json)
        VALUES (?, 'discovered', NULL, ?, ?, ?)
      `).run(job.id, job.applicationEndDate, ts, JSON.stringify(job));

      return { action: 'inserted', job, deadlineChanged: false, previousEndDate: null };
    }

    const deadlineChanged = Boolean(
      job.applicationEndDate &&
        existing.applicationEndDate &&
        job.applicationEndDate !== existing.applicationEndDate,
    );

    const hasMaterialChange =
      deadlineChanged ||
      (job.applicationEndDate !== null && existing.applicationEndDate === null) ||
      (job.applicationStartDate !== null && existing.applicationStartDate === null) ||
      (job.totalVacancies !== null && job.totalVacancies !== existing.totalVacancies) ||
      (job.salaryGrade !== null && existing.salaryGrade === null) ||
      (job.applicationFee !== null && existing.applicationFee === null) ||
      (job.pdfUrl !== null && existing.pdfUrl === null) ||
      (job.applicationUrl !== null && existing.applicationUrl === null);

    if (!hasMaterialChange) {
      db.prepare('UPDATE jobs SET last_seen_at = ? WHERE id = ?').run(ts, existing.id);
      return {
        action: 'unchanged',
        job: { ...existing, lastSeenAt: ts },
        deadlineChanged: false,
        previousEndDate: existing.previousEndDate,
      };
    }

    const merged: JobRecord = {
      ...existing,
      fingerprint: job.fingerprint,
      publicationDate: job.publicationDate ?? existing.publicationDate,
      publicationDateRaw: job.publicationDateRaw ?? existing.publicationDateRaw,
      applicationStartDate: job.applicationStartDate ?? existing.applicationStartDate,
      applicationStartDateRaw: job.applicationStartDateRaw ?? existing.applicationStartDateRaw,
      applicationEndDate: job.applicationEndDate ?? existing.applicationEndDate,
      applicationEndDateRaw: job.applicationEndDateRaw ?? existing.applicationEndDateRaw,
      applicationStatus: job.applicationStatus !== 'unknown' ? job.applicationStatus : existing.applicationStatus,
      totalVacancies: job.totalVacancies ?? existing.totalVacancies,
      educationRequirements: job.educationRequirements ?? existing.educationRequirements,
      ageRequirements: job.ageRequirements ?? existing.ageRequirements,
      salaryGrade: job.salaryGrade ?? existing.salaryGrade,
      applicationFee: job.applicationFee ?? existing.applicationFee,
      applicationUrl: job.applicationUrl ?? existing.applicationUrl,
      pdfUrl: job.pdfUrl ?? existing.pdfUrl,
      verificationStatus: job.verificationStatus === 'verified' ? 'verified' : existing.verificationStatus,
      lastUpdatedAt: ts,
      lastSeenAt: ts,
      previousEndDate: deadlineChanged ? existing.applicationEndDate : existing.previousEndDate,
      rawSnippet: job.rawSnippet ?? existing.rawSnippet,
    };

    db.prepare(`
      UPDATE jobs SET
        fingerprint = ?, publication_date = ?, publication_date_raw = ?,
        application_start_date = ?, application_start_date_raw = ?,
        application_end_date = ?, application_end_date_raw = ?,
        application_status = ?, total_vacancies = ?, education_requirements = ?,
        age_requirements = ?, salary_grade = ?, application_fee = ?,
        application_url = ?, pdf_url = ?, verification_status = ?,
        last_updated_at = ?, last_seen_at = ?, previous_end_date = ?, raw_snippet = ?
      WHERE id = ?
    `).run(
      merged.fingerprint,
      merged.publicationDate,
      merged.publicationDateRaw,
      merged.applicationStartDate,
      merged.applicationStartDateRaw,
      merged.applicationEndDate,
      merged.applicationEndDateRaw,
      merged.applicationStatus,
      merged.totalVacancies,
      merged.educationRequirements,
      merged.ageRequirements,
      merged.salaryGrade,
      merged.applicationFee,
      merged.applicationUrl,
      merged.pdfUrl,
      merged.verificationStatus,
      merged.lastUpdatedAt,
      merged.lastSeenAt,
      merged.previousEndDate,
      merged.rawSnippet,
      merged.id,
    );

    db.prepare(`
      INSERT INTO job_history (job_id, change_type, old_end_date, new_end_date, changed_at, snapshot_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      merged.id,
      deadlineChanged ? 'deadline_changed' : 'updated',
      existing.applicationEndDate,
      merged.applicationEndDate,
      ts,
      JSON.stringify(merged),
    );

    return {
      action: 'updated',
      job: merged,
      deadlineChanged,
      previousEndDate: deadlineChanged ? existing.applicationEndDate : null,
    };
  }

  private buildWhereClause(options: JobFilterOptions = {}): { sql: string; params: Array<string | number> } {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (options.status && options.status !== 'all') {
      clauses.push('application_status = ?');
      params.push(options.status);
    }
    if (options.organization) {
      clauses.push('LOWER(organization) LIKE ?');
      params.push(`%${options.organization.toLowerCase()}%`);
    }
    if (options.sourceId) {
      clauses.push('source_id = ?');
      params.push(options.sourceId);
    }
    if (options.search) {
      clauses.push('(LOWER(organization) LIKE ? OR LOWER(job_title) LIKE ? OR LOWER(circular_title) LIKE ?)');
      const term = `%${options.search.toLowerCase()}%`;
      params.push(term, term, term);
    }
    if (options.fromDate) {
      clauses.push('application_end_date >= ?');
      params.push(options.fromDate);
    }
    if (options.toDate) {
      clauses.push('application_end_date <= ?');
      params.push(options.toDate);
    }

    return {
      sql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
      params,
    };
  }

  async listJobs(options: JobFilterOptions = {}): Promise<JobRecord[]> {
    const { sql: whereSql, params } = this.buildWhereClause(options);
    const allowedSortCols = new Set(['discovered_at', 'application_end_date', 'last_updated_at', 'organization']);
    const sortBy = allowedSortCols.has(options.sortBy || '') ? options.sortBy! : 'discovered_at';
    const sortDir = options.sortDir === 'asc' ? 'ASC' : 'DESC';
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 500);
    const offset = Math.max(options.offset ?? 0, 0);

    const query = `
      SELECT * FROM jobs
      ${whereSql}
      ORDER BY ${sortBy} IS NULL, ${sortBy} ${sortDir}
      LIMIT ? OFFSET ?
    `;
    const rows = this.getDb().prepare(query).all(...params, limit, offset) as SqlRow[];
    return rows.map(mapJobRow);
  }

  async countJobs(options: JobFilterOptions = {}): Promise<number> {
    const { sql: whereSql, params } = this.buildWhereClause(options);
    const row = this.getDb()
      .prepare(`SELECT COUNT(*) as cnt FROM jobs ${whereSql}`)
      .get(...params) as { cnt: number };
    return Number(row.cnt);
  }

  async updateJobStatus(id: string, status: JobRecord['applicationStatus']): Promise<void> {
    this.getDb()
      .prepare('UPDATE jobs SET application_status = ?, last_updated_at = ? WHERE id = ?')
      .run(status, nowIso(), id);
  }

  async hasNotificationBeenSent(
    jobId: string,
    type: NotificationRecord['type'],
    messageHash?: string,
  ): Promise<boolean> {
    if (messageHash) {
      const row = this.getDb()
        .prepare("SELECT 1 FROM notifications WHERE job_id = ? AND type = ? AND message_hash = ? AND status = 'sent' LIMIT 1")
        .get(jobId, type, messageHash);
      return Boolean(row);
    }
    const row = this.getDb()
      .prepare("SELECT 1 FROM notifications WHERE job_id = ? AND type = ? AND status = 'sent' LIMIT 1")
      .get(jobId, type);
    return Boolean(row);
  }

  async recordNotification(notification: Omit<NotificationRecord, 'id'>): Promise<void> {
    this.getDb()
      .prepare(`
        INSERT INTO notifications (job_id, type, channel, status, message_hash, error_message, sent_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        notification.jobId,
        notification.type,
        notification.channel,
        notification.status,
        notification.messageHash,
        notification.errorMessage,
        notification.sentAt,
        notification.createdAt,
      );
  }

  async getRecentNotifications(limit = 50): Promise<NotificationRecord[]> {
    const rows = this.getDb()
      .prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT ?')
      .all(limit) as SqlRow[];
    return rows.map((r) => ({
      id: Number(r.id),
      jobId: String(r.job_id),
      type: r.type as NotificationRecord['type'],
      channel: 'telegram',
      status: r.status as NotificationRecord['status'],
      messageHash: String(r.message_hash),
      errorMessage: (r.error_message as string | null) ?? null,
      sentAt: (r.sent_at as string | null) ?? null,
      createdAt: String(r.created_at),
    }));
  }

  async upsertSourceHealth(health: SourceHealth): Promise<void> {
    this.getDb()
      .prepare(`
        INSERT INTO source_health (
          source_id, source_name, url, category, strategy, active,
          last_successful_check, last_attempted_check, last_error,
          consecutive_failures, total_jobs_discovered, reliability_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(source_id) DO UPDATE SET
          source_name = excluded.source_name,
          url = excluded.url,
          category = excluded.category,
          strategy = excluded.strategy,
          active = excluded.active,
          last_successful_check = excluded.last_successful_check,
          last_attempted_check = excluded.last_attempted_check,
          last_error = excluded.last_error,
          consecutive_failures = excluded.consecutive_failures,
          total_jobs_discovered = excluded.total_jobs_discovered,
          reliability_status = excluded.reliability_status
      `)
      .run(
        health.sourceId,
        health.sourceName,
        health.url,
        health.category,
        health.strategy,
        health.active ? 1 : 0,
        health.lastSuccessfulCheck,
        health.lastAttemptedCheck,
        health.lastError,
        health.consecutiveFailures,
        health.totalJobsDiscovered,
        health.reliabilityStatus,
      );
  }

  async listSourceHealth(): Promise<SourceHealth[]> {
    const rows = this.getDb()
      .prepare('SELECT * FROM source_health ORDER BY source_name ASC')
      .all() as SqlRow[];
    return rows.map((r) => ({
      sourceId: String(r.source_id),
      sourceName: String(r.source_name),
      url: String(r.url),
      category: r.category as SourceHealth['category'],
      strategy: r.strategy as SourceHealth['strategy'],
      active: Boolean(r.active),
      lastSuccessfulCheck: (r.last_successful_check as string | null) ?? null,
      lastAttemptedCheck: (r.last_attempted_check as string | null) ?? null,
      lastError: (r.last_error as string | null) ?? null,
      consecutiveFailures: Number(r.consecutive_failures || 0),
      totalJobsDiscovered: Number(r.total_jobs_discovered || 0),
      reliabilityStatus: r.reliability_status as SourceHealth['reliabilityStatus'],
    }));
  }

  async recordMonitoringRun(run: MonitoringRunRecord): Promise<void> {
    this.getDb()
      .prepare(`
        INSERT INTO monitoring_runs (
          id, started_at, finished_at, duration_ms, sources_checked,
          sources_succeeded, sources_failed, new_circulars, updated_circulars,
          deadline_changes, duplicates_skipped, notifications_sent,
          notifications_failed, status, errors_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        run.id,
        run.startedAt,
        run.finishedAt,
        run.durationMs,
        run.sourcesChecked,
        run.sourcesSucceeded,
        run.sourcesFailed,
        run.newCirculars,
        run.updatedCirculars,
        run.deadlineChanges,
        run.duplicatesSkipped,
        run.notificationsSent,
        run.notificationsFailed,
        run.status,
        JSON.stringify(run.errors),
      );
  }

  async listMonitoringRuns(limit = 20): Promise<MonitoringRunRecord[]> {
    const rows = this.getDb()
      .prepare('SELECT * FROM monitoring_runs ORDER BY started_at DESC LIMIT ?')
      .all(limit) as SqlRow[];
    return rows.map((r) => ({
      id: String(r.id),
      startedAt: String(r.started_at),
      finishedAt: String(r.finished_at),
      durationMs: Number(r.duration_ms),
      sourcesChecked: Number(r.sources_checked),
      sourcesSucceeded: Number(r.sources_succeeded),
      sourcesFailed: Number(r.sources_failed),
      newCirculars: Number(r.new_circulars),
      updatedCirculars: Number(r.updated_circulars),
      deadlineChanges: Number(r.deadline_changes),
      duplicatesSkipped: Number(r.duplicates_skipped),
      notificationsSent: Number(r.notifications_sent),
      notificationsFailed: Number(r.notifications_failed),
      status: r.status as MonitoringRunRecord['status'],
      errors: JSON.parse(String(r.errors_json || '[]')) as string[],
    }));
  }

  async getDashboardStats(todayIso: string): Promise<DashboardStats> {
    const db = this.getDb();
    const total = Number((db.prepare('SELECT COUNT(*) as c FROM jobs').get() as { c: number }).c);
    const newToday = Number(
      (db.prepare('SELECT COUNT(*) as c FROM jobs WHERE discovered_at LIKE ?').get(`${todayIso}%`) as { c: number }).c,
    );
    const active = Number(
      (db.prepare("SELECT COUNT(*) as c FROM jobs WHERE application_status IN ('open', 'closing_soon', 'closing_today')").get() as { c: number }).c,
    );
    const upcoming = Number(
      (db.prepare("SELECT COUNT(*) as c FROM jobs WHERE application_status = 'upcoming'").get() as { c: number }).c,
    );
    const closingSoon = Number(
      (db.prepare("SELECT COUNT(*) as c FROM jobs WHERE application_status IN ('closing_soon', 'closing_today')").get() as { c: number }).c,
    );
    const expired = Number(
      (db.prepare("SELECT COUNT(*) as c FROM jobs WHERE application_status = 'expired'").get() as { c: number }).c,
    );
    const monitoredSources = Number(
      (db.prepare('SELECT COUNT(*) as c FROM source_health').get() as { c: number }).c,
    );
    const activeSources = Number(
      (db.prepare('SELECT COUNT(*) as c FROM source_health WHERE active = 1').get() as { c: number }).c,
    );
    const lastRun = db
      .prepare("SELECT finished_at FROM monitoring_runs WHERE status IN ('completed', 'partial') ORDER BY started_at DESC LIMIT 1")
      .get() as { finished_at: string } | undefined;
    const notificationsSent = Number(
      (db.prepare("SELECT COUNT(*) as c FROM notifications WHERE status = 'sent'").get() as { c: number }).c,
    );

    return {
      totalCirculars: total,
      newToday,
      activeApplications: active,
      upcomingApplications: upcoming,
      closingSoon,
      expiredApplications: expired,
      monitoredSources,
      activeSources,
      lastSuccessfulRun: lastRun?.finished_at ?? null,
      totalNotificationsSent: notificationsSent,
    };
  }
}
