import type { JobRepository } from '../database/types.js';
import type { JobRecord } from '../types.js';
import { escapeHtml } from '../notifications/formatter.js';
import { formatDhakaDateTime, getLocalDateString } from '../utils/time.js';
import { evaluateJobDeadline } from '../monitoring/deadline-monitor.js';

export const BOT_COMMANDS = [
  { command: 'start', description: 'Start the BD Government Job Radar bot' },
  { command: 'help', description: 'Display available commands' },
  { command: 'latest', description: 'Show the latest government job circulars' },
  { command: 'today', description: 'Show circulars discovered today' },
  { command: 'upcoming', description: 'Show upcoming application opportunities' },
  { command: 'closing', description: 'Show jobs with approaching deadlines' },
  { command: 'expired', description: 'Show expired application circulars' },
  { command: 'search', description: 'Search jobs by organization or title' },
  { command: 'stats', description: 'Show monitoring statistics' },
  { command: 'sources', description: 'Show monitored government sources' },
];

function formatJobListItem(job: JobRecord, index: number): string {
  const evalResult = evaluateJobDeadline(job);
  const deadline = job.applicationEndDate ?? 'Not specified';
  const remaining =
    evalResult.daysRemaining !== null && evalResult.daysRemaining >= 0
      ? ` (${evalResult.daysRemaining === 0 ? 'Today' : `${evalResult.daysRemaining}d left`})`
      : '';
  return [
    `<b>${index + 1}. ${escapeHtml(job.jobTitle)}</b>`,
    `🏢 ${escapeHtml(job.organization)}`,
    `⏳ Deadline: ${escapeHtml(deadline)}${remaining}`,
    `🔗 ${escapeHtml(job.applicationUrl || job.officialCircularUrl)}`,
  ].join('\n');
}

/**
 * Pure command router — easy to unit test with mocked repository.
 */
export async function handleBotCommand(rawText: string, repo: JobRepository): Promise<string> {
  const trimmed = rawText.trim();
  const [rawCmd, ...argParts] = trimmed.split(/\s+/);
  const command = rawCmd.toLowerCase().split('@')[0];
  const args = argParts.join(' ').trim();
  const today = getLocalDateString();

  switch (command) {
    case '/start':
      return [
        '🇧🇩 <b>Welcome to BD Government Job Radar!</b>',
        '',
        'Automated monitoring for official Bangladesh government job circulars with deadline reminders.',
        '',
        'Use /help to view all available commands.',
      ].join('\n');

    case '/help':
      return [
        '🤖 <b>Available Commands</b>',
        '',
        ...BOT_COMMANDS.map((c) => `/${c.command} — ${c.description}`),
        '',
        'Example: <code>/search BPSC</code>',
      ].join('\n');

    case '/latest': {
      const jobs = await repo.listJobs({ limit: 8, sortBy: 'discovered_at', sortDir: 'desc' });
      if (jobs.length === 0) return 'ℹ️ No government job circulars stored yet.';
      return ['🆕 <b>Latest Government Job Circulars</b>', '', ...jobs.map(formatJobListItem)].join('\n\n');
    }

    case '/today': {
      const all = await repo.listJobs({ limit: 100, sortBy: 'discovered_at', sortDir: 'desc' });
      const todays = all.filter((j) => j.discoveredAt.startsWith(today));
      if (todays.length === 0) return `ℹ️ No new circulars discovered today (${today}).`;
      return [`📅 <b>Circulars Discovered Today (${today})</b>`, '', ...todays.slice(0, 10).map(formatJobListItem)].join('\n\n');
    }

    case '/upcoming': {
      const jobs = await repo.listJobs({ status: 'upcoming', limit: 10, sortBy: 'application_end_date', sortDir: 'asc' });
      if (jobs.length === 0) return 'ℹ️ No upcoming application circulars right now.';
      return ['📅 <b>Upcoming Government Job Applications</b>', '', ...jobs.map(formatJobListItem)].join('\n\n');
    }

    case '/closing': {
      const todayJobs = await repo.listJobs({ status: 'closing_today', limit: 5, sortBy: 'application_end_date', sortDir: 'asc' });
      const soonJobs = await repo.listJobs({ status: 'closing_soon', limit: 8, sortBy: 'application_end_date', sortDir: 'asc' });
      const combined = [...todayJobs, ...soonJobs].slice(0, 10);
      if (combined.length === 0) return 'ℹ️ No circulars with deadlines closing within 7 days.';
      return ['🚨 <b>Closing Soon (Next 7 Days)</b>', '', ...combined.map(formatJobListItem)].join('\n\n');
    }

    case '/expired': {
      const jobs = await repo.listJobs({ status: 'expired', limit: 8, sortBy: 'application_end_date', sortDir: 'desc' });
      if (jobs.length === 0) return 'ℹ️ No expired circulars recorded.';
      return ['🗄️ <b>Recently Expired Circulars</b>', '', ...jobs.map(formatJobListItem)].join('\n\n');
    }

    case '/search': {
      if (!args || args.length < 2) {
        return 'Usage: <code>/search keyword</code> (e.g., <code>/search Bank</code>)';
      }
      const jobs = await repo.listJobs({ search: args, limit: 8 });
      if (jobs.length === 0) return `🔍 No circulars found matching "<b>${escapeHtml(args)}</b>".`;
      return [`🔍 <b>Search Results for "${escapeHtml(args)}"</b>`, '', ...jobs.map(formatJobListItem)].join('\n\n');
    }

    case '/stats': {
      const stats = await repo.getDashboardStats(today);
      return [
        '📊 <b>BD Government Job Radar — Statistics</b>',
        '',
        `📄 Total Circulars: <b>${stats.totalCirculars}</b>`,
        `🆕 Discovered Today: <b>${stats.newToday}</b>`,
        `✅ Active Applications: <b>${stats.activeApplications}</b>`,
        `📅 Upcoming: <b>${stats.upcomingApplications}</b>`,
        `⏳ Closing Soon (≤7d): <b>${stats.closingSoon}</b>`,
        `🗄️ Expired: <b>${stats.expiredApplications}</b>`,
        `🌐 Monitored Sources: <b>${stats.activeSources}/${stats.monitoredSources}</b>`,
        `📨 Notifications Sent: <b>${stats.totalNotificationsSent}</b>`,
        `🕒 Last Successful Run: <b>${escapeHtml(formatDhakaDateTime(stats.lastSuccessfulRun))}</b>`,
      ].join('\n');
    }

    case '/sources': {
      const sources = await repo.listSourceHealth();
      if (sources.length === 0) return 'ℹ️ No source health records available yet.';
      const lines = sources.map((s) => {
        const icon = s.reliabilityStatus === 'healthy' ? '🟢' : s.reliabilityStatus === 'degraded' ? '🟡' : s.reliabilityStatus === 'unavailable' ? '🔴' : '⚪';
        return `${icon} <b>${escapeHtml(s.sourceName)}</b> (${s.strategy}) — ${escapeHtml(s.reliabilityStatus)}`;
      });
      return ['🌐 <b>Monitored Government Sources</b>', '', ...lines].join('\n');
    }

    default:
      return '❓ Unknown command. Send /help to see all supported commands.';
  }
}
