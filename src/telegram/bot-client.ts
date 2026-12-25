import type { NotificationSender } from '../notifications/notification-engine.js';
import { logger } from '../utils/logger.js';

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; type: string; username?: string; first_name?: string };
    text?: string;
    date: number;
  };
}

export interface TelegramClientOptions {
  botToken: string;
  defaultChatId?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Telegram Bot API client using native fetch. Never logs or exposes the bot token.
 */
export class TelegramBotClient implements NotificationSender {
  private readonly botToken: string;
  private readonly defaultChatId: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseUrl: string;

  constructor(options: TelegramClientOptions) {
    this.botToken = options.botToken;
    this.defaultChatId = options.defaultChatId ?? '';
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.maxRetries = options.maxRetries ?? 2;
    this.baseUrl = `https://api.telegram.org/bot${this.botToken}`;
  }

  isConfigured(): boolean {
    return Boolean(this.botToken && this.defaultChatId);
  }

  private async request<T>(method: string, payload?: Record<string, unknown>): Promise<T> {
    if (!this.botToken) {
      throw new Error('TELEGRAM_BOT_TOKEN is not configured');
    }

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const response = await fetch(`${this.baseUrl}/${method}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload ? JSON.stringify(payload) : undefined,
          signal: controller.signal,
        });

        const data = (await response.json()) as {
          ok: boolean;
          result?: T;
          description?: string;
          error_code?: number;
        };

        if (!response.ok || !data.ok) {
          const msg = data.description || `Telegram API HTTP ${response.status}`;
          // Do not retry 400/401/403 client errors
          if (response.status >= 400 && response.status < 500 && response.status !== 429) {
            throw new Error(`Telegram API error (${response.status}): ${msg}`);
          }
          throw new Error(`Telegram API error (${response.status}): ${msg}`);
        }

        return data.result as T;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (lastError.message.includes('(400)') || lastError.message.includes('(401)') || lastError.message.includes('(403)')) {
          break;
        }
        if (attempt < this.maxRetries) {
          await sleep(1000 * Math.pow(2, attempt));
        }
      } finally {
        clearTimeout(timer);
      }
    }

    throw lastError ?? new Error(`Telegram request failed for ${method}`);
  }

  async getMe(): Promise<{ id: number; username: string; first_name: string }> {
    return this.request('getMe');
  }

  async sendMessage(
    text: string,
    chatId: string = this.defaultChatId,
    parseMode: 'HTML' = 'HTML',
  ): Promise<{ ok: boolean; messageId?: number; error?: string }> {
    if (!chatId) {
      return { ok: false, error: 'TELEGRAM_CHAT_ID is not configured' };
    }
    try {
      const truncated = text.length > 4096 ? text.slice(0, 4090) + '...' : text;
      const result = await this.request<{ message_id: number }>('sendMessage', {
        chat_id: chatId,
        text: truncated,
        parse_mode: parseMode,
        disable_web_page_preview: true,
      });
      return { ok: true, messageId: result.message_id };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('Failed to send Telegram message', { error: msg });
      return { ok: false, error: msg };
    }
  }

  /**
   * Send a circular PDF document to Telegram (by URL or binary Buffer).
   */
  async sendDocument(
    document: string | Buffer,
    options: {
      chatId?: string;
      caption?: string;
      filename?: string;
      parseMode?: 'HTML';
    } = {},
  ): Promise<{ ok: boolean; messageId?: number; error?: string }> {
    const chatId = options.chatId ?? this.defaultChatId;
    if (!chatId) {
      return { ok: false, error: 'TELEGRAM_CHAT_ID is not configured' };
    }
    const caption = (options.caption ?? '').slice(0, 1020);
    try {
      if (typeof document === 'string') {
        const result = await this.request<{ message_id: number }>('sendDocument', {
          chat_id: chatId,
          document,
          caption,
          parse_mode: options.parseMode ?? 'HTML',
        });
        return { ok: true, messageId: result.message_id };
      }

      const form = new FormData();
      form.append('chat_id', chatId);
      if (caption) form.append('caption', caption);
      form.append('parse_mode', options.parseMode ?? 'HTML');
      form.append(
        'document',
        new Blob([new Uint8Array(document)], { type: 'application/pdf' }),
        options.filename ?? 'circular.pdf',
      );
      const response = await fetch(`${this.baseUrl}/sendDocument`, {
        method: 'POST',
        body: form,
      });
      const data = (await response.json()) as {
        ok: boolean;
        result?: { message_id: number };
        description?: string;
      };
      if (!response.ok || !data.ok) {
        return { ok: false, error: data.description || `HTTP ${response.status}` };
      }
      return { ok: true, messageId: data.result?.message_id };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('Failed to send Telegram document', { error: msg });
      return { ok: false, error: msg };
    }
  }

  /**
   * Send a circular image/photo to Telegram (by URL or binary Buffer).
   */
  async sendPhoto(
    photo: string | Buffer,
    options: {
      chatId?: string;
      caption?: string;
      filename?: string;
      parseMode?: 'HTML';
    } = {},
  ): Promise<{ ok: boolean; messageId?: number; error?: string }> {
    const chatId = options.chatId ?? this.defaultChatId;
    if (!chatId) {
      return { ok: false, error: 'TELEGRAM_CHAT_ID is not configured' };
    }
    const caption = (options.caption ?? '').slice(0, 1020);
    try {
      if (typeof photo === 'string') {
        const result = await this.request<{ message_id: number }>('sendPhoto', {
          chat_id: chatId,
          photo,
          caption,
          parse_mode: options.parseMode ?? 'HTML',
        });
        return { ok: true, messageId: result.message_id };
      }

      const form = new FormData();
      form.append('chat_id', chatId);
      if (caption) form.append('caption', caption);
      form.append('parse_mode', options.parseMode ?? 'HTML');
      form.append(
        'photo',
        new Blob([new Uint8Array(photo)], { type: 'image/png' }),
        options.filename ?? 'circular.png',
      );
      const response = await fetch(`${this.baseUrl}/sendPhoto`, {
        method: 'POST',
        body: form,
      });
      const data = (await response.json()) as {
        ok: boolean;
        result?: { message_id: number };
        description?: string;
      };
      if (!response.ok || !data.ok) {
        return { ok: false, error: data.description || `HTTP ${response.status}` };
      }
      return { ok: true, messageId: data.result?.message_id };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('Failed to send Telegram photo', { error: msg });
      return { ok: false, error: msg };
    }
  }

  async getUpdates(offset?: number, timeoutSec = 20): Promise<TelegramUpdate[]> {
    return this.request<TelegramUpdate[]>('getUpdates', {
      offset,
      timeout: timeoutSec,
      allowed_updates: ['message'],
    });
  }

  async setMyCommands(commands: Array<{ command: string; description: string }>): Promise<boolean> {
    return this.request<boolean>('setMyCommands', { commands });
  }
}
