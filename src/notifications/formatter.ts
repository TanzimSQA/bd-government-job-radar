import type { JobRecord, MonitoringReport } from '../types.js';
import { formatDhakaDateTime } from '../utils/time.js';

/**
 * Safely escape HTML special characters for Telegram HTML parse_mode.
 */
export function escapeHtml(input: string | null | undefined): string {
  if (!input) return '';
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function displayDate(iso: string | null, raw: string | null): string {
  if (iso && raw && raw !== iso) return `${iso} (${raw})`;
  if (iso) return iso;
  if (raw) return raw;
  return 'Not Specified';
}

export function formatNewCircularMessage(job: JobRecord): string {
  const lines = [
    '🇧🇩 <b>NEW GOVERNMENT JOB CIRCULAR</b>',
    '',
    `🏢 <b>Organization:</b> ${escapeHtml(job.organization)}`,
    `💼 <b>Position:</b> ${escapeHtml(job.jobTitle)}`,
    `📢 <b>Publication Date:</b> ${escapeHtml(displayDate(job.publicationDate, job.publicationDateRaw))}`,
    `📅 <b>Application Starts:</b> ${escapeHtml(displayDate(job.applicationStartDate, job.applicationStartDateRaw))}`,
    `⏳ <b>Application Deadline:</b> ${escapeHtml(displayDate(job.applicationEndDate, job.applicationEndDateRaw))}`,
    `👥 <b>Vacancies:</b> ${escapeHtml(job.totalVacancies ?? 'Not Specified')}`,
    `🎓 <b>Qualification:</b> ${escapeHtml(job.educationRequirements ?? 'Not Specified')}`,
    `💰 <b>Salary:</b> ${escapeHtml(job.salaryGrade ?? 'Not Specified')}`,
    `💳 <b>Application Fee:</b> ${escapeHtml(job.applicationFee ?? 'Not Specified')}`,
    `🔗 <b>Official Circular:</b> ${escapeHtml(job.officialCircularUrl)}`,
  ];

  if (job.applicationUrl) {
    lines.push(`📝 <b>Apply Online:</b> ${escapeHtml(job.applicationUrl)}`);
  }
  if (job.pdfUrl && job.pdfUrl !== job.officialCircularUrl) {
    lines.push(`📄 <b>Circular PDF:</b> ${escapeHtml(job.pdfUrl)}`);
  }

  lines.push('', `Source: ${escapeHtml(job.sourceWebsite)}`, '🤖 BD Government Job Radar');
  return lines.join('\n');
}

export function formatDeadlineReminderMessage(job: JobRecord, daysRemaining: number): string {
  const remainingText =
    daysRemaining === 0
      ? 'Closing Today!'
      : daysRemaining === 1
        ? '1 Day'
        : `${daysRemaining} Days`;

  const applyUrl = job.applicationUrl || job.officialCircularUrl;
  return [
    '🚨 <b>GOVERNMENT JOB DEADLINE REMINDER</b>',
    '',
    `🏢 <b>Organization:</b> ${escapeHtml(job.organization)}`,
    `💼 <b>Position:</b> ${escapeHtml(job.jobTitle)}`,
    `⏰ <b>Remaining Time:</b> ${escapeHtml(remainingText)}`,
    `📅 <b>Application Deadline:</b> ${escapeHtml(displayDate(job.applicationEndDate, job.applicationEndDateRaw))}`,
    `🔗 <b>Apply Here:</b> ${escapeHtml(applyUrl)}`,
    '',
    "⚠️ Don't miss the application deadline!",
    '🤖 BD Government Job Radar',
  ].join('\n');
}

export function formatDeadlineChangedMessage(job: JobRecord, previousEndDate: string): string {
  return [
    '🔄 <b>GOVERNMENT JOB DEADLINE UPDATED</b>',
    '',
    `🏢 <b>Organization:</b> ${escapeHtml(job.organization)}`,
    `💼 <b>Position:</b> ${escapeHtml(job.jobTitle)}`,
    `📆 <b>Previous Deadline:</b> ${escapeHtml(previousEndDate)}`,
    `📅 <b>New Deadline:</b> ${escapeHtml(displayDate(job.applicationEndDate, job.applicationEndDateRaw))}`,
    `🔗 <b>Official Circular:</b> ${escapeHtml(job.officialCircularUrl)}`,
    '',
    '🤖 BD Government Job Radar',
  ].join('\n');
}

export function formatMonitoringSummaryMessage(report: MonitoringReport): string {
  const durationSec = (report.durationMs / 1000).toFixed(1);
  return [
    '📊 <b>BD JOB RADAR — MONITORING REPORT</b>',
    '',
    `🕒 <b>Time:</b> ${escapeHtml(formatDhakaDateTime(report.finishedAt))}`,
    `🌐 <b>Sources Checked:</b> ${report.sourcesChecked} (✅ ${report.sourcesSucceeded} | ❌ ${report.sourcesFailed})`,
    `🆕 <b>New Circulars:</b> ${report.newCirculars}`,
    `🔄 <b>Updated Circulars:</b> ${report.updatedCirculars}`,
    `📅 <b>Deadline Changes:</b> ${report.deadlineChanges}`,
    `⏰ <b>Approaching Deadlines:</b> ${report.deadlinesApproaching.length}`,
    `📨 <b>Notifications Sent:</b> ${report.notificationsSent}`,
    `♻️ <b>Duplicates Skipped:</b> ${report.duplicatesSkipped}`,
    `⏱ <b>Duration:</b> ${durationSec}s`,
  ].join('\n');
}
