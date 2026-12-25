import type { JobRepository } from '../database/types.js';
import type { JobRecord, NotificationType } from '../types.js';
import { generateMessageHash } from '../utils/fingerprint.js';
import { nowIso } from '../utils/time.js';
import { logger } from '../utils/logger.js';

export interface NotificationSender {
  sendMessage(text: string, chatId?: string): Promise<{ ok: boolean; messageId?: number; error?: string }>;
  sendDocument?(
    document: string | Buffer,
    options?: { chatId?: string; caption?: string; filename?: string; parseMode?: 'HTML' },
  ): Promise<{ ok: boolean; messageId?: number; error?: string }>;
  sendPhoto?(
    photo: string | Buffer,
    options?: { chatId?: string; caption?: string; filename?: string; parseMode?: 'HTML' },
  ): Promise<{ ok: boolean; messageId?: number; error?: string }>;
}

export class NotificationEngine {
  private readonly repo: JobRepository;
  private readonly sender: NotificationSender;
  private readonly dryRun: boolean;

  constructor(repo: JobRepository, sender: NotificationSender, dryRun = false) {
    this.repo = repo;
    this.sender = sender;
    this.dryRun = dryRun;
  }

  async sendDeduped(
    jobId: string,
    type: NotificationType,
    text: string,
    extraKey = '',
  ): Promise<{ sent: boolean; skipped: boolean; error?: string }> {
    const messageHash = generateMessageHash(jobId, type, extraKey);
    const alreadySent = await this.repo.hasNotificationBeenSent(jobId, type, messageHash);
    if (alreadySent) {
      return { sent: false, skipped: true };
    }

    const createdAt = nowIso();

    if (this.dryRun) {
      logger.info('DRY-RUN notification suppressed', { jobId, type, messageHash });
      return { sent: false, skipped: true };
    }

    const result = await this.sender.sendMessage(text);
    if (result.ok) {
      await this.repo.recordNotification({
        jobId,
        type,
        channel: 'telegram',
        status: 'sent',
        messageHash,
        errorMessage: null,
        sentAt: nowIso(),
        createdAt,
      });
      return { sent: true, skipped: false };
    }

    await this.repo.recordNotification({
      jobId,
      type,
      channel: 'telegram',
      status: 'failed',
      messageHash,
      errorMessage: result.error ?? 'Unknown Telegram API error',
      sentAt: null,
      createdAt,
    });
    return { sent: false, skipped: false, error: result.error };
  }

  /**
   * Deliver a circular notification with optional PDF document attachment.
   * Always sends the formatted text message (links + metadata), and if a valid PDF buffer
   * is available, attaches the PDF document right after with safe fallback on failure.
   */
  async sendCircularWithMedia(
    job: JobRecord,
    text: string,
    pdf?: { buffer: Buffer; filename: string } | null,
  ): Promise<{ sent: boolean; skipped: boolean; error?: string }> {
    const primary = await this.sendDeduped(job.id, 'new_circular', text);
    if (primary.skipped || !primary.sent) return primary;

    if (pdf && this.sender.sendDocument && !this.dryRun) {
      try {
        const caption = `📄 <b>Official Circular PDF</b>\n🏢 ${job.organization}\n💼 ${job.jobTitle}\n🔗 ${job.officialCircularUrl}`.slice(0, 1000);
        const docRes = await this.sender.sendDocument(pdf.buffer, {
          caption,
          filename: pdf.filename,
          parseMode: 'HTML',
        });
        if (!docRes.ok) {
          logger.warn('PDF attachment failed (text alert already delivered)', {
            jobId: job.id,
            error: docRes.error,
          });
        }
      } catch (err) {
        logger.warn('PDF attachment threw error (text alert already delivered)', {
          jobId: job.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return primary;
  }

  shouldNotifyNewCircular(job: JobRecord): boolean {
    return job.applicationStatus !== 'expired';
  }
}
