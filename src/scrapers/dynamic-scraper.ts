import { chromium } from 'playwright';
import type { RawJobCandidate, SourceConfig } from '../types.js';
import { isSafeHttpUrl } from '../utils/url.js';
import { detectAntiBotProtection } from './http-fetcher.js';
import { parseListingHtml } from './static-scraper.js';
import { logger } from '../utils/logger.js';

export interface DynamicScrapeOptions {
  timeoutMs?: number;
  userAgent?: string;
  maxPages?: number;
  allowLocalhost?: boolean;
}

/**
 * Scrape JavaScript-rendered government websites using headless Chromium via Playwright.
 * Supports multi-page pagination and aborts responsibly on anti-bot/CAPTCHA challenges.
 */
export async function scrapeDynamicSource(
  source: SourceConfig,
  options: DynamicScrapeOptions = {},
): Promise<RawJobCandidate[]> {
  const {
    timeoutMs = 25000,
    userAgent = 'BDGovernmentJobRadar/1.0 (+https://github.com/TanzimSQA/bd-government-job-radar)',
    maxPages = source.maxPages,
    allowLocalhost = false,
  } = options;

  if (!isSafeHttpUrl(source.url, allowLocalhost)) {
    throw new Error(`Unsafe URL blocked: ${source.url}`);
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent,
    timezoneId: 'Asia/Dhaka',
    locale: 'en-US',
    ignoreHTTPSErrors: false,
  });

  // Block heavy unnecessary media assets to reduce load on government servers
  await context.route('**/*.{png,jpg,jpeg,gif,webp,svg,woff,woff2,mp4,webm}', (route) => route.abort());

  const page = await context.newPage();
  page.setDefaultTimeout(timeoutMs);

  const allCandidates: RawJobCandidate[] = [];
  const visitedUrls = new Set<string>();
  let currentUrl: string | null = source.url;

  try {
    for (let pageNum = 1; pageNum <= Math.min(source.maxPages, maxPages) && currentUrl; pageNum++) {
      if (visitedUrls.has(currentUrl)) break;
      visitedUrls.add(currentUrl);

      const response = await page.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      if (!response || !response.ok()) {
        const status = response?.status() ?? 'NO_RESPONSE';
        throw new Error(`Playwright navigation failed with status ${status}`);
      }

      // Brief settle for client-side rendering
      await page.waitForLoadState('networkidle', { timeout: Math.min(8000, timeoutMs) }).catch(() => {
        logger.debug('Network idle wait timed out; continuing with rendered DOM', { url: currentUrl });
      });

      const html = await page.content();
      if (detectAntiBotProtection(html)) {
        throw new Error('Anti-bot/CAPTCHA challenge detected — skipping responsibly');
      }

      const { candidates, nextPageUrl } = parseListingHtml(html, currentUrl, source, {
        allowLocalhost,
      });
      allCandidates.push(...candidates);

      if (nextPageUrl) {
        currentUrl = nextPageUrl;
      } else if (source.selectors?.nextPage && pageNum < maxPages) {
        const nextBtn = page.locator(source.selectors.nextPage).first();
        if ((await nextBtn.count()) > 0 && (await nextBtn.isVisible())) {
          await nextBtn.click();
          await page.waitForLoadState('domcontentloaded', { timeout: timeoutMs });
          currentUrl = page.url();
        } else {
          break;
        }
      } else {
        break;
      }
    }
  } finally {
    await context.close();
    await browser.close();
  }

  return allCandidates;
}
