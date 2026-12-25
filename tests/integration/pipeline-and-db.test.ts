import { describe, expect, it } from 'vitest';
import { SqliteJobRepository } from '../../src/database/sqlite-repository.js';
import { NotificationEngine, type NotificationSender } from '../../src/notifications/notification-engine.js';
import {
  escapeHtml,
  formatDeadlineChangedMessage,
  formatDeadlineReminderMessage,
  formatNewCircularMessage,
} from '../../src/notifications/formatter.js';
import { handleBotCommand } from '../../src/telegram/bot-commands.js';
import { buildJobRecord } from '../../src/extractors/job-extractor.js';
import { evaluateJobDeadline } from '../../src/monitoring/deadline-monitor.js';
import { isPathAllowed } from '../../src/scrapers/robots.js';

function createFictionalJob(overrides: {
  url: string;
  title: string;
  endDate: string;
  startDate?: string;
}) {
  const job = buildJobRecord({
    sourceId: 'fictional-src',
    sourceName: '[FICTIONAL] Sample Ministry',
    sourceUrl: 'https://sample.gov.bd/',
    organization: '[FICTIONAL] Sample Ministry',
    title: overrides.title,
    circularTitle: overrides.title,
    circularUrl: overrides.url,
    applicationUrl: 'https://sample.teletalk.com.bd/',
    pdfUrl: null,
    rawText: 'Total Vacancies: 10 | Salary: Grade-9 | Fee: BDT 200',
    rawPublicationDate: '2026-12-20',
    rawStartDate: overrides.startDate ?? '2026-12-21',
    rawEndDate: overrides.endDate,
    fetchedAt: '2026-12-25T09:00:00.000Z',
  });
  job.applicationStatus = evaluateJobDeadline(job, '2026-12-25').status;
  return job;
}

describe('SQLite Persistence, Deduplication, Formatting & Mocked Telegram', () => {
  it('escapes HTML safely and formats Telegram notifications cleanly', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    const job = createFictionalJob({
      url: 'https://sample.gov.bd/circular-1',
      title: 'Assistant Officer <Test>',
      endDate: '2027-01-20',
    });
    const newMsg = formatNewCircularMessage(job);
    expect(newMsg).toContain('NEW GOVERNMENT JOB CIRCULAR');
    expect(newMsg).toContain('&lt;Test&gt;');
    expect(newMsg).toContain('BD Government Job Radar');

    const remMsg = formatDeadlineReminderMessage(job, 3);
    expect(remMsg).toContain('3 Days');

    const chgMsg = formatDeadlineChangedMessage(job, '2027-01-10');
    expect(chgMsg).toContain('DEADLINE UPDATED');
    expect(chgMsg).toContain('2027-01-10');
  });

  it('persists jobs, prevents duplicates, detects deadline changes, and deduplicates notifications', async () => {
    const repo = new SqliteJobRepository(':memory:');
    await repo.init();

    const sentMessages: string[] = [];
    const mockSender: NotificationSender = {
      async sendMessage(text: string) {
        sentMessages.push(text);
        return { ok: true, messageId: sentMessages.length };
      },
    };
    const notifier = new NotificationEngine(repo, mockSender, false);

    // 1. Insert new job
    const job1 = createFictionalJob({
      url: 'https://sample.gov.bd/job-101',
      title: 'Junior Engineer',
      endDate: '2027-01-15',
    });
    const res1 = await repo.upsertJob(job1);
    expect(res1.action).toBe('inserted');

    // 2. Duplicate re-insert (same normalized URL with tracking param)
    const dupJob = createFictionalJob({
      url: 'https://sample.gov.bd/job-101?utm_source=social',
      title: 'Junior Engineer',
      endDate: '2027-01-15',
    });
    const resDup = await repo.upsertJob(dupJob);
    expect(resDup.action).toBe('unchanged');

    // 3. Deadline extension detected
    const updatedJob = createFictionalJob({
      url: 'https://sample.gov.bd/job-101',
      title: 'Junior Engineer',
      endDate: '2027-01-30',
    });
    const resUpd = await repo.upsertJob(updatedJob);
    expect(resUpd.action).toBe('updated');
    expect(resUpd.deadlineChanged).toBe(true);
    expect(resUpd.previousEndDate).toBe('2027-01-15');

    // 4. Notification deduplication
    const firstSend = await notifier.sendDeduped(job1.id, 'new_circular', formatNewCircularMessage(job1));
    const secondSend = await notifier.sendDeduped(job1.id, 'new_circular', formatNewCircularMessage(job1));
    expect(firstSend.sent).toBe(true);
    expect(secondSend.skipped).toBe(true);
    expect(sentMessages).toHaveLength(1);

    // 5. Bot commands work against repository
    expect(await handleBotCommand('/start', repo)).toContain('Welcome');
    expect(await handleBotCommand('/help', repo)).toContain('/latest');
    expect(await handleBotCommand('/latest', repo)).toContain('Junior Engineer');
    expect(await handleBotCommand('/search Junior', repo)).toContain('Junior Engineer');
    expect(await handleBotCommand('/stats', repo)).toContain('Total Circulars');

    await repo.close();
  });

  it('handles Telegram API failures gracefully without crashing', async () => {
    const repo = new SqliteJobRepository(':memory:');
    await repo.init();
    const failingSender: NotificationSender = {
      async sendMessage() {
        return { ok: false, error: 'Simulated 502 Bad Gateway' };
      },
    };
    const notifier = new NotificationEngine(repo, failingSender, false);
    const res = await notifier.sendDeduped('job_fail_1', 'new_circular', 'hello');
    expect(res.sent).toBe(false);
    expect(res.error).toContain('502');
    const recent = await repo.getRecentNotifications(5);
    expect(recent[0].status).toBe('failed');
    await repo.close();
  });

  it('respects robots.txt allow/disallow precedence', () => {
    expect(isPathAllowed('/public/jobs', { disallow: ['/admin'], allow: ['/public'] })).toBe(true);
    expect(isPathAllowed('/admin/panel', { disallow: ['/admin'], allow: [] })).toBe(false);
  });
});
