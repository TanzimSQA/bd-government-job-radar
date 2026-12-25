import fs from 'node:fs';
import path from 'node:path';
import type { AppEnv } from '../config/env.js';
import type { JobRepository } from '../database/types.js';
import type { MonitoringReport, SourceConfig } from '../types.js';
import { SourceRegistry } from '../sources/source-registry.js';
import { scrapeSource } from '../scrapers/scraper-engine.js';
import { downloadAndParsePdf } from '../parsers/pdf-parser.js';
import { buildJobRecord } from '../extractors/job-extractor.js';
import { evaluateJobDeadline } from '../monitoring/deadline-monitor.js';
import { computeNextSourceHealth } from '../monitoring/health-tracker.js';
import {
  formatDeadlineChangedMessage,
  formatDeadlineReminderMessage,
  formatMonitoringSummaryMessage,
  formatNewCircularMessage,
} from '../notifications/formatter.js';
import type { NotificationEngine } from '../notifications/notification-engine.js';
import { getLocalDateString, nowIso } from '../utils/time.js';
import { logger } from '../utils/logger.js';

export interface MonitorRunnerOptions {
  env: AppEnv;
  repo: JobRepository;
  notificationEngine: NotificationEngine;
  registry?: SourceRegistry;
  allowLocalhost?: boolean;
  sourceFilter?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runMonitoringCycle(options: MonitorRunnerOptions): Promise<MonitoringReport> {
  const { env, repo, notificationEngine, allowLocalhost = false, sourceFilter } = options;
  const registry = options.registry ?? new SourceRegistry(env.SOURCES_CONFIG_PATH);

  const startedAt = nowIso();
  const startMs = Date.now();
  const todayIso = getLocalDateString();
  const runId = `run_${startMs}`;

  let sources: SourceConfig[] = registry.getActive();
  if (sourceFilter) {
    sources = sources.filter((s) => s.id === sourceFilter);
  }

  const existingHealthMap = new Map((await repo.listSourceHealth()).map((h) => [h.sourceId, h]));

  let sourcesSucceeded = 0;
  let sourcesFailed = 0;
  let newCirculars = 0;
  let updatedCirculars = 0;
  let deadlineChanges = 0;
  let duplicatesSkipped = 0;
  let notificationsSent = 0;
  let notificationsFailed = 0;
  const errors: string[] = [];
  const sourceStatuses: MonitoringReport['sourceStatuses'] = [];

  // Process sources in bounded parallel batches for fast, reliable monitoring runs
  const CONCURRENCY = 4;
  for (let i = 0; i < sources.length; i += CONCURRENCY) {
    const batch = sources.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (source) => {
        const srcStart = Date.now();
        try {
          const candidates = await scrapeSource(source, {
            timeoutMs: env.REQUEST_TIMEOUT_MS,
            maxRetries: env.MAX_RETRIES,
            userAgent: env.USER_AGENT,
            respectRobotsTxt: env.RESPECT_ROBOTS_TXT,
            maxPages: env.MAX_PAGES_PER_SOURCE,
            allowLocalhost,
          });

          for (const candidate of candidates) {
            let pdfText = '';
            let pdfAttachment: { buffer: Buffer; filename: string } | null = null;
            if (env.ENABLE_PDF_PARSING && candidate.pdfUrl) {
              const pdfResult = await downloadAndParsePdf(candidate.pdfUrl, {
                timeoutMs: env.REQUEST_TIMEOUT_MS,
                maxBytes: env.PDF_DOWNLOAD_MAX_BYTES,
                userAgent: env.USER_AGENT,
                allowLocalhost,
              });
              if (pdfResult) {
                pdfText = pdfResult.text;
              }
              // Download valid PDF buffer up to 15 MB for Telegram document attachment
              if (!pdfAttachment && candidate.pdfUrl) {
                try {
                  const pr = await fetch(candidate.pdfUrl, {
                    headers: { 'User-Agent': env.USER_AGENT },
                    signal: AbortSignal.timeout(15000),
                  });
                  if (pr.ok) {
                    const buf = Buffer.from(await pr.arrayBuffer());
                    if (buf.length > 0 && buf.length <= 15 * 1024 * 1024 && buf.subarray(0, 5).toString('ascii').startsWith('%PDF-')) {
                      pdfAttachment = {
                        buffer: buf,
                        filename: `${source.id}-${Date.now()}.pdf`,
                      };
                    }
                  }
                } catch {
                  // Ignore optional PDF download error; text + official link still delivered
                }
              }
            }

            const record = buildJobRecord(candidate, pdfText);
            const deadlineEval = evaluateJobDeadline(record, todayIso);
            record.applicationStatus = deadlineEval.status;

            const upsert = await repo.upsertJob(record);

            if (upsert.action === 'inserted') {
              newCirculars++;
              if (notificationEngine.shouldNotifyNewCircular(upsert.job)) {
                const msg = formatNewCircularMessage(upsert.job);
                const notifyRes = await notificationEngine.sendCircularWithMedia(upsert.job, msg, pdfAttachment);
                if (notifyRes.sent) notificationsSent++;
                if (notifyRes.error) notificationsFailed++;
              }
            } else if (upsert.action === 'updated') {
              updatedCirculars++;
              if (upsert.deadlineChanged && upsert.previousEndDate) {
                deadlineChanges++;
                const msg = formatDeadlineChangedMessage(upsert.job, upsert.previousEndDate);
                const notifyRes = await notificationEngine.sendDeduped(
                  upsert.job.id,
                  'deadline_changed',
                  msg,
                  upsert.job.applicationEndDate ?? '',
                );
                if (notifyRes.sent) notificationsSent++;
                if (notifyRes.error) notificationsFailed++;
              }
            } else {
              duplicatesSkipped++;
            }
          }

          sourcesSucceeded++;
          sourceStatuses.push({
            sourceId: source.id,
            sourceName: source.name,
            ok: true,
            itemsFound: candidates.length,
            durationMs: Date.now() - srcStart,
          });

          await repo.upsertSourceHealth(
            computeNextSourceHealth(source, existingHealthMap.get(source.id), {
              ok: true,
              itemsFound: candidates.length,
            }),
          );
        } catch (err) {
          sourcesFailed++;
          const errorMsg = err instanceof Error ? err.message : String(err);
          errors.push(`${source.id}: ${errorMsg}`);
          logger.warn('Source scraping failed', { sourceId: source.id, error: errorMsg });

          sourceStatuses.push({
            sourceId: source.id,
            sourceName: source.name,
            ok: false,
            itemsFound: 0,
            error: errorMsg,
            durationMs: Date.now() - srcStart,
          });

          await repo.upsertSourceHealth(
            computeNextSourceHealth(source, existingHealthMap.get(source.id), {
              ok: false,
              itemsFound: 0,
              error: errorMsg,
            }),
          );
        }
      }),
    );

    if (i + CONCURRENCY < sources.length) {
      await sleep(800);
    }
  }

  // Re-evaluate all persisted jobs for deadline reminders & status transitions
  const allJobs = await repo.listJobs({ limit: 500 });
  const deadlinesApproaching: MonitoringReport['deadlinesApproaching'] = [];

  for (const job of allJobs) {
    const evalResult = evaluateJobDeadline(job, todayIso);
    if (evalResult.status !== job.applicationStatus) {
      await repo.updateJobStatus(job.id, evalResult.status);
      job.applicationStatus = evalResult.status;
    }

    if (evalResult.daysRemaining !== null && evalResult.daysRemaining >= 0 && evalResult.daysRemaining <= 7) {
      deadlinesApproaching.push({
        jobId: job.id,
        organization: job.organization,
        jobTitle: job.jobTitle,
        applicationEndDate: job.applicationEndDate!,
        daysRemaining: evalResult.daysRemaining,
      });
    }

    if (evalResult.reminderType && evalResult.daysRemaining !== null) {
      const msg = formatDeadlineReminderMessage(job, evalResult.daysRemaining);
      const notifyRes = await notificationEngine.sendDeduped(
        job.id,
        evalResult.reminderType,
        msg,
        job.applicationEndDate ?? '',
      );
      if (notifyRes.sent) notificationsSent++;
      if (notifyRes.error) notificationsFailed++;
    }
  }

  const finishedAt = nowIso();
  const status: MonitoringReport['status'] =
    sources.length === 0 || sourcesSucceeded > 0
      ? sourcesFailed > 0
        ? 'partial'
        : 'completed'
      : 'failed';

  const report: MonitoringReport = {
    id: runId,
    timezone: env.TZ,
    startedAt,
    finishedAt,
    durationMs: Date.now() - startMs,
    sourcesChecked: sources.length,
    sourcesSucceeded,
    sourcesFailed,
    newCirculars,
    updatedCirculars,
    deadlineChanges,
    duplicatesSkipped,
    notificationsSent,
    notificationsFailed,
    status,
    errors,
    deadlinesApproaching,
    sourceStatuses,
  };

  await repo.recordMonitoringRun(report);

  // Send summary notification only when meaningful changes occurred or heartbeat is enabled
  const hasChanges = newCirculars > 0 || deadlineChanges > 0 || notificationsSent > 0;
  if (hasChanges || env.TELEGRAM_HEARTBEAT_ENABLED) {
    await notificationEngine.sendDeduped(runId, 'summary', formatMonitoringSummaryMessage(report));
  }

  // Persist structured JSON report to reports/
  fs.mkdirSync(path.resolve(env.REPORTS_DIR), { recursive: true });
  const latestReportPath = path.join(path.resolve(env.REPORTS_DIR), 'latest-report.json');
  fs.writeFileSync(latestReportPath, JSON.stringify(report, null, 2), 'utf8');

  logger.info('Monitoring cycle completed', {
    runId,
    status,
    sourcesChecked: report.sourcesChecked,
    newCirculars,
    updatedCirculars,
    duplicatesSkipped,
    notificationsSent,
    durationMs: report.durationMs,
  });

  return report;
}
