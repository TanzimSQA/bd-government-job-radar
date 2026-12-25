import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from './config/env.js';
import { createRepository } from './database/factory.js';
import { backupSqliteDatabase } from './database/backup.js';
import { SourceRegistry } from './sources/source-registry.js';
import { TelegramBotClient } from './telegram/bot-client.js';
import { BOT_COMMANDS, handleBotCommand } from './telegram/bot-commands.js';
import { NotificationEngine } from './notifications/notification-engine.js';
import { runMonitoringCycle } from './scheduler/monitor-runner.js';
import { getLocalDateString } from './utils/time.js';
import { logger } from './utils/logger.js';

function getArgFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function getArgValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : undefined;
}

async function exportDashboardSnapshot(): Promise<void> {
  const env = loadEnv();
  const repo = createRepository(env);
  await repo.init();
  try {
    const today = getLocalDateString();
    const stats = await repo.getDashboardStats(today);
    const jobs = await repo.listJobs({ limit: 500, sortBy: 'discovered_at', sortDir: 'desc' });
    const sources = await repo.listSourceHealth();
    const runs = await repo.listMonitoringRuns(20);
    const notifications = await repo.getRecentNotifications(30);

    const payload = {
      generatedAt: new Date().toISOString(),
      timezone: env.TZ,
      stats,
      jobs,
      sources,
      runs,
      notifications: notifications.map((n) => ({
        jobId: n.jobId,
        type: n.type,
        status: n.status,
        sentAt: n.sentAt,
        createdAt: n.createdAt,
      })),
    };

    const outDir = path.resolve('./dashboard/public/data');
    fs.mkdirSync(outDir, { recursive: true });
    const outFile = path.join(outDir, 'radar-data.json');
    fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), 'utf8');
    logger.info('Dashboard data snapshot exported', { outFile, jobs: jobs.length });
  } finally {
    await repo.close();
  }
}

async function startBotPolling(): Promise<void> {
  const env = loadEnv();
  if (!env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is required to run the bot command listener.');
  }

  const repo = createRepository(env);
  await repo.init();

  const client = new TelegramBotClient({
    botToken: env.TELEGRAM_BOT_TOKEN,
    defaultChatId: env.TELEGRAM_CHAT_ID,
  });

  const allowedIds = new Set(
    env.TELEGRAM_ALLOWED_CHAT_IDS.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

  await client.setMyCommands(BOT_COMMANDS);
  const me = await client.getMe();
  logger.info('Telegram bot polling started', { username: me.username });

  let offset: number | undefined;
  let running = true;

  const stop = () => {
    running = false;
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  try {
    while (running) {
      try {
        const updates = await client.getUpdates(offset, 20);
        for (const update of updates) {
          offset = update.update_id + 1;
          const msg = update.message;
          if (!msg?.text?.startsWith('/')) continue;
          const chatId = String(msg.chat.id);
          if (allowedIds.size > 0 && !allowedIds.has(chatId)) {
            await client.sendMessage('⛔ Unauthorized chat ID.', chatId);
            continue;
          }
          const reply = await handleBotCommand(msg.text, repo);
          await client.sendMessage(reply, chatId);
        }
      } catch (err) {
        logger.error('Bot polling error', { error: err instanceof Error ? err.message : String(err) });
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  } finally {
    await repo.close();
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0] || 'monitor';
  const env = loadEnv();

  if (command === 'migrate') {
    const repo = createRepository(env);
    await repo.init();
    const health = await repo.healthCheck();
    await repo.close();
    console.log(JSON.stringify({ command: 'migrate', health }, null, 2));
    return;
  }

  if (command === 'health') {
    const registry = new SourceRegistry(env.SOURCES_CONFIG_PATH);
    const repo = createRepository(env);
    await repo.init();
    const dbHealth = await repo.healthCheck();
    await repo.close();
    console.log(
      JSON.stringify(
        {
          command: 'health',
          timezone: env.TZ,
          database: dbHealth,
          sources: registry.getMetadata(),
          telegramConfigured: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === 'export-dashboard') {
    await exportDashboardSnapshot();
    return;
  }

  if (command === 'bot') {
    await startBotPolling();
    return;
  }

  if (command === 'monitor') {
    const dryRun = getArgFlag(args, '--dry-run') || env.TELEGRAM_DRY_RUN || !env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID;
    const sourceFilter = getArgValue(args, '--source');

    if (env.DB_DRIVER === 'sqlite') {
      backupSqliteDatabase(env.SQLITE_DB_PATH, 7);
    }

    const repo = createRepository(env);
    await repo.init();

    const telegramClient = new TelegramBotClient({
      botToken: env.TELEGRAM_BOT_TOKEN,
      defaultChatId: env.TELEGRAM_CHAT_ID,
    });
    const notificationEngine = new NotificationEngine(repo, telegramClient, dryRun);

    try {
      const report = await runMonitoringCycle({
        env,
        repo,
        notificationEngine,
        sourceFilter,
      });
      await exportDashboardSnapshot();
      console.log(JSON.stringify(report, null, 2));
    } finally {
      await repo.close();
    }
    return;
  }

  console.error(`Unknown command: ${command}. Valid commands: monitor, bot, migrate, health, export-dashboard`);
  process.exit(1);
}

main().catch((err) => {
  logger.error('Fatal CLI error', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
