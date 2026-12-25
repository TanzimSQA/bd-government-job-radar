import pg from 'pg';
import type {
  DashboardStats,
  JobFilterOptions,
  JobRecord,
  MonitoringRunRecord,
  NotificationRecord,
  SourceHealth,
} from '../types.js';
import { POSTGRES_MIGRATION_V1 } from './migrations.js';
import type { JobRepository, UpsertJobResult } from './types.js';
import { nowIso } from '../utils/time.js';

const { Pool } = pg;

function mapRow(row: Record<string, unknown>): JobRecord {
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

/**
 * Production PostgreSQL repository adapter for persistent cloud & GitHub Actions deployments.
 */
export class PostgresJobRepository implements JobRepository {
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    if (!connectionString) {
      throw new Error('DATABASE_URL is required when DB_DRIVER=postgres');
    }
    this.pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 30000 });
  }

  async init(): Promise<void> {
    await this.pool.query(POSTGRES_MIGRATION_V1);
    await this.pool.query(
      'INSERT INTO schema_migrations (version) VALUES (1) ON CONFLICT (version) DO NOTHING',
    );
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async healthCheck(): Promise<{ ok: boolean; driver: string; detail?: string }> {
    try {
      const res = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM jobs');
      return { ok: true, driver: 'postgres', detail: `jobs=${res.rows[0].cnt}` };
    } catch (err) {
      return { ok: false, driver: 'postgres', detail: err instanceof Error ? err.message : String(err) };
    }
  }

  async getJobById(id: string): Promise<JobRecord | null> {
    const res = await this.pool.query('SELECT * FROM jobs WHERE id = $1', [id]);
    return res.rows[0] ? mapRow(res.rows[0]) : null;
  }

  async getJobByNormalizedUrl(url: string): Promise<JobRecord | null> {
    const res = await this.pool.query('SELECT * FROM jobs WHERE normalized_url = $1', [url]);
    return res.rows[0] ? mapRow(res.rows[0]) : null;
  }

  async getJobByFingerprint(fingerprint: string): Promise<JobRecord | null> {
    const res = await this.pool.query('SELECT * FROM jobs WHERE fingerprint = $1', [fingerprint]);
    return res.rows[0] ? mapRow(res.rows[0]) : null;
  }

  async upsertJob(job: JobRecord): Promise<UpsertJobResult> {
    const existing =
      (await this.getJobByNormalizedUrl(job.normalizedUrl)) ??
      (await this.getJobByFingerprint(job.fingerprint));
    const ts = nowIso();

    if (!existing) {
      await this.pool.query(
        `INSERT INTO jobs (
          id, fingerprint, normalized_url, source_id, source_website, organization,
          job_title, circular_title, publication_date, publication_date_raw,
          application_start_date, application_start_date_raw, application_end_date,
          application_end_date_raw, application_status, total_vacancies,
          education_requirements, age_requirements, salary_grade, application_fee,
          official_circular_url, application_url, pdf_url, verification_status,
          discovered_at, last_updated_at, last_seen_at, previous_end_date, raw_snippet
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29
        )`,
        [
          job.id, job.fingerprint, job.normalizedUrl, job.sourceId, job.sourceWebsite, job.organization,
          job.jobTitle, job.circularTitle, job.publicationDate, job.publicationDateRaw,
          job.applicationStartDate, job.applicationStartDateRaw, job.applicationEndDate,
          job.applicationEndDateRaw, job.applicationStatus, job.totalVacancies,
          job.educationRequirements, job.ageRequirements, job.salaryGrade, job.applicationFee,
          job.officialCircularUrl, job.applicationUrl, job.pdfUrl, job.verificationStatus,
          job.discoveredAt || ts, ts, ts, null, job.rawSnippet,
        ],
      );
      await this.pool.query(
        `INSERT INTO job_history (job_id, change_type, old_end_date, new_end_date, changed_at, snapshot_json)
         VALUES ($1, 'discovered', NULL, $2, $3, $4)`,
        [job.id, job.applicationEndDate, ts, JSON.stringify(job)],
      );
      return { action: 'inserted', job, deadlineChanged: false, previousEndDate: null };
    }

    const deadlineChanged = Boolean(
      job.applicationEndDate && existing.applicationEndDate && job.applicationEndDate !== existing.applicationEndDate,
    );
    const hasMaterialChange =
      deadlineChanged ||
      (job.applicationEndDate !== null && existing.applicationEndDate === null) ||
      (job.applicationStartDate !== null && existing.applicationStartDate === null) ||
      (job.totalVacancies !== null && job.totalVacancies !== existing.totalVacancies) ||
      (job.pdfUrl !== null && existing.pdfUrl === null);

    if (!hasMaterialChange) {
      await this.pool.query('UPDATE jobs SET last_seen_at = $1 WHERE id = $2', [ts, existing.id]);
      return { action: 'unchanged', job: { ...existing, lastSeenAt: ts }, deadlineChanged: false, previousEndDate: existing.previousEndDate };
    }

    const merged: JobRecord = {
      ...existing,
      applicationStartDate: job.applicationStartDate ?? existing.applicationStartDate,
      applicationStartDateRaw: job.applicationStartDateRaw ?? existing.applicationStartDateRaw,
      applicationEndDate: job.applicationEndDate ?? existing.applicationEndDate,
      applicationEndDateRaw: job.applicationEndDateRaw ?? existing.applicationEndDateRaw,
      applicationStatus: job.applicationStatus !== 'unknown' ? job.applicationStatus : existing.applicationStatus,
      totalVacancies: job.totalVacancies ?? existing.totalVacancies,
      pdfUrl: job.pdfUrl ?? existing.pdfUrl,
      lastUpdatedAt: ts,
      lastSeenAt: ts,
      previousEndDate: deadlineChanged ? existing.applicationEndDate : existing.previousEndDate,
    };

    await this.pool.query(
      `UPDATE jobs SET
        application_start_date=$1, application_start_date_raw=$2,
        application_end_date=$3, application_end_date_raw=$4,
        application_status=$5, total_vacancies=$6, pdf_url=$7,
        last_updated_at=$8, last_seen_at=$9, previous_end_date=$10
       WHERE id=$11`,
      [
        merged.applicationStartDate, merged.applicationStartDateRaw,
        merged.applicationEndDate, merged.applicationEndDateRaw,
        merged.applicationStatus, merged.totalVacancies, merged.pdfUrl,
        merged.lastUpdatedAt, merged.lastSeenAt, merged.previousEndDate,
        merged.id,
      ],
    );

    return { action: 'updated', job: merged, deadlineChanged, previousEndDate: deadlineChanged ? existing.applicationEndDate : null };
  }

  async listJobs(options: JobFilterOptions = {}): Promise<JobRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (options.status && options.status !== 'all') {
      clauses.push(`application_status = $${idx++}`);
      params.push(options.status);
    }
    if (options.search) {
      clauses.push(`(LOWER(organization) LIKE $${idx} OR LOWER(job_title) LIKE $${idx} OR LOWER(circular_title) LIKE $${idx})`);
      params.push(`%${options.search.toLowerCase()}%`);
      idx++;
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 500);
    const offset = Math.max(options.offset ?? 0, 0);
    params.push(limit, offset);
    const res = await this.pool.query(
      `SELECT * FROM jobs ${where} ORDER BY discovered_at DESC LIMIT $${idx++} OFFSET $${idx++}`,
      params,
    );
    return res.rows.map(mapRow);
  }

  async countJobs(options: JobFilterOptions = {}): Promise<number> {
    const res = options.status && options.status !== 'all'
      ? await this.pool.query('SELECT COUNT(*)::int AS cnt FROM jobs WHERE application_status = $1', [options.status])
      : await this.pool.query('SELECT COUNT(*)::int AS cnt FROM jobs');
    return Number(res.rows[0].cnt);
  }

  async updateJobStatus(id: string, status: JobRecord['applicationStatus']): Promise<void> {
    await this.pool.query('UPDATE jobs SET application_status = $1, last_updated_at = $2 WHERE id = $3', [status, nowIso(), id]);
  }

  async hasNotificationBeenSent(jobId: string, type: NotificationRecord['type'], messageHash?: string): Promise<boolean> {
    const res = messageHash
      ? await this.pool.query("SELECT 1 FROM notifications WHERE job_id=$1 AND type=$2 AND message_hash=$3 AND status='sent' LIMIT 1", [jobId, type, messageHash])
      : await this.pool.query("SELECT 1 FROM notifications WHERE job_id=$1 AND type=$2 AND status='sent' LIMIT 1", [jobId, type]);
    return res.rowCount !== null && res.rowCount > 0;
  }

  async recordNotification(n: Omit<NotificationRecord, 'id'>): Promise<void> {
    await this.pool.query(
      `INSERT INTO notifications (job_id, type, channel, status, message_hash, error_message, sent_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [n.jobId, n.type, n.channel, n.status, n.messageHash, n.errorMessage, n.sentAt, n.createdAt],
    );
  }

  async getRecentNotifications(limit = 50): Promise<NotificationRecord[]> {
    const res = await this.pool.query('SELECT * FROM notifications ORDER BY id DESC LIMIT $1', [limit]);
    return res.rows.map((r) => ({
      id: Number(r.id),
      jobId: String(r.job_id),
      type: r.type,
      channel: 'telegram',
      status: r.status,
      messageHash: String(r.message_hash),
      errorMessage: r.error_message ?? null,
      sentAt: r.sent_at ?? null,
      createdAt: String(r.created_at),
    }));
  }

  async upsertSourceHealth(h: SourceHealth): Promise<void> {
    await this.pool.query(
      `INSERT INTO source_health (
        source_id, source_name, url, category, strategy, active,
        last_successful_check, last_attempted_check, last_error,
        consecutive_failures, total_jobs_discovered, reliability_status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT (source_id) DO UPDATE SET
        source_name=EXCLUDED.source_name, last_successful_check=EXCLUDED.last_successful_check,
        last_attempted_check=EXCLUDED.last_attempted_check, last_error=EXCLUDED.last_error,
        consecutive_failures=EXCLUDED.consecutive_failures,
        total_jobs_discovered=EXCLUDED.total_jobs_discovered,
        reliability_status=EXCLUDED.reliability_status`,
      [
        h.sourceId, h.sourceName, h.url, h.category, h.strategy, h.active,
        h.lastSuccessfulCheck, h.lastAttemptedCheck, h.lastError,
        h.consecutiveFailures, h.totalJobsDiscovered, h.reliabilityStatus,
      ],
    );
  }

  async listSourceHealth(): Promise<SourceHealth[]> {
    const res = await this.pool.query('SELECT * FROM source_health ORDER BY source_name ASC');
    return res.rows.map((r) => ({
      sourceId: String(r.source_id),
      sourceName: String(r.source_name),
      url: String(r.url),
      category: r.category,
      strategy: r.strategy,
      active: Boolean(r.active),
      lastSuccessfulCheck: r.last_successful_check ?? null,
      lastAttemptedCheck: r.last_attempted_check ?? null,
      lastError: r.last_error ?? null,
      consecutiveFailures: Number(r.consecutive_failures || 0),
      totalJobsDiscovered: Number(r.total_jobs_discovered || 0),
      reliabilityStatus: r.reliability_status,
    }));
  }

  async recordMonitoringRun(run: MonitoringRunRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO monitoring_runs (
        id, started_at, finished_at, duration_ms, sources_checked,
        sources_succeeded, sources_failed, new_circulars, updated_circulars,
        deadline_changes, duplicates_skipped, notifications_sent,
        notifications_failed, status, errors_json
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        run.id, run.startedAt, run.finishedAt, run.durationMs, run.sourcesChecked,
        run.sourcesSucceeded, run.sourcesFailed, run.newCirculars, run.updatedCirculars,
        run.deadlineChanges, run.duplicatesSkipped, run.notificationsSent,
        run.notificationsFailed, run.status, JSON.stringify(run.errors),
      ],
    );
  }

  async listMonitoringRuns(limit = 20): Promise<MonitoringRunRecord[]> {
    const res = await this.pool.query('SELECT * FROM monitoring_runs ORDER BY started_at DESC LIMIT $1', [limit]);
    return res.rows.map((r) => ({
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
      status: r.status,
      errors: JSON.parse(String(r.errors_json || '[]')),
    }));
  }

  async getDashboardStats(todayIso: string): Promise<DashboardStats> {
    const res = await this.pool.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE discovered_at LIKE $1)::int AS new_today,
        COUNT(*) FILTER (WHERE application_status IN ('open','closing_soon','closing_today'))::int AS active,
        COUNT(*) FILTER (WHERE application_status = 'upcoming')::int AS upcoming,
        COUNT(*) FILTER (WHERE application_status IN ('closing_soon','closing_today'))::int AS closing_soon,
        COUNT(*) FILTER (WHERE application_status = 'expired')::int AS expired
      FROM jobs
    `, [`${todayIso}%`]);
    const srcRes = await this.pool.query(
      'SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE active)::int AS active FROM source_health',
    );
    const runRes = await this.pool.query(
      "SELECT finished_at FROM monitoring_runs WHERE status IN ('completed','partial') ORDER BY started_at DESC LIMIT 1",
    );
    const notifRes = await this.pool.query(
      "SELECT COUNT(*)::int AS cnt FROM notifications WHERE status = 'sent'",
    );
    return {
      totalCirculars: res.rows[0].total,
      newToday: res.rows[0].new_today,
      activeApplications: res.rows[0].active,
      upcomingApplications: res.rows[0].upcoming,
      closingSoon: res.rows[0].closing_soon,
      expiredApplications: res.rows[0].expired,
      monitoredSources: srcRes.rows[0].total,
      activeSources: srcRes.rows[0].active,
      lastSuccessfulRun: runRes.rows[0]?.finished_at ?? null,
      totalNotificationsSent: notifRes.rows[0].cnt,
    };
  }
}
