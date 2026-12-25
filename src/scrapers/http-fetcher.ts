import { isSafeHttpUrl } from '../utils/url.js';
import { logger } from '../utils/logger.js';

export interface FetchOptions {
  timeoutMs?: number;
  maxRetries?: number;
  userAgent?: string;
  allowLocalhost?: boolean;
  headers?: Record<string, string>;
}

const ANTI_BOT_MARKERS = [
  'cf-browser-verification',
  'challenge-platform',
  'recaptcha',
  'hcaptcha',
  'verify you are human',
  'checking your browser',
];

export function detectAntiBotProtection(html: string): boolean {
  const sample = html.slice(0, 8000).toLowerCase();
  return ANTI_BOT_MARKERS.some((marker) => sample.includes(marker));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch HTML with SSRF protection, timeouts, exponential backoff retries, and anti-bot detection.
 */
export async function fetchHtmlWithRetry(url: string, options: FetchOptions = {}): Promise<string> {
  const {
    timeoutMs = 25000,
    maxRetries = 3,
    userAgent = 'BDGovernmentJobRadar/1.0 (+https://github.com/TanzimSQA/bd-government-job-radar)',
    allowLocalhost = false,
    headers = {},
  } = options;

  if (!isSafeHttpUrl(url, allowLocalhost)) {
    throw new Error(`Unsafe URL blocked: ${url}`);
  }

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
          ...headers,
        },
        signal: controller.signal,
        redirect: 'follow',
      });

      if (!response.ok) {
        if (response.status === 403 || response.status === 401 || response.status === 451) {
          throw new Error(`Access restricted (HTTP ${response.status}) — skipping without bypass`);
        }
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const html = await response.text();
      if (detectAntiBotProtection(html)) {
        throw new Error('Anti-bot/CAPTCHA challenge detected — skipping responsibly');
      }

      return html;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      const nonRetryable =
        lastError.message.includes('Access restricted') ||
        lastError.message.includes('Anti-bot/CAPTCHA') ||
        lastError.message.includes('Unsafe URL');

      if (nonRetryable || attempt === maxRetries) {
        break;
      }

      const backoffMs = Math.min(8000, 1000 * Math.pow(2, attempt));
      logger.warn('Retrying HTTP request', { url, attempt: attempt + 1, backoffMs, error: lastError.message });
      await sleep(backoffMs);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error(`Failed to fetch ${url}`);
}
