import type { RawJobCandidate, SourceConfig } from '../types.js';
import { scrapeStaticSource } from './static-scraper.js';
import { scrapeDynamicSource } from './dynamic-scraper.js';
import { checkRobotsAllowed } from './robots.js';
import { fetchHtmlWithRetry } from './http-fetcher.js';
import * as cheerio from 'cheerio';
import { cleanUnicodeText } from '../parsers/bangla-numerals.js';
import { resolveUrl } from '../utils/url.js';
import { nowIso } from '../utils/time.js';
import { logger } from '../utils/logger.js';

export interface ScrapeSourceOptions {
  timeoutMs?: number;
  maxRetries?: number;
  userAgent?: string;
  respectRobotsTxt?: boolean;
  maxPages?: number;
  allowLocalhost?: boolean;
}

async function scrapeRssSource(source: SourceConfig, options: ScrapeSourceOptions): Promise<RawJobCandidate[]> {
  const xml = await fetchHtmlWithRetry(source.url, {
    timeoutMs: options.timeoutMs,
    maxRetries: options.maxRetries,
    userAgent: options.userAgent,
    allowLocalhost: options.allowLocalhost,
    headers: { Accept: 'application/rss+xml, application/xml, text/xml;q=0.9' },
  });

  const $ = cheerio.load(xml, { xmlMode: true });
  const fetchedAt = nowIso();
  const candidates: RawJobCandidate[] = [];

  $('item, entry').each((_i, el) => {
    const title = cleanUnicodeText($(el).find('title').first().text());
    const linkRaw =
      $(el).find('link').first().attr('href') || $(el).find('link').first().text();
    const link = resolveUrl(linkRaw, source.url, options.allowLocalhost);
    if (!title || !link) return;

    const description = cleanUnicodeText($(el).find('description, summary').first().text());
    const pubDate = cleanUnicodeText($(el).find('pubDate, published, updated').first().text()) || null;

    candidates.push({
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.url,
      organization: source.name,
      title,
      circularTitle: title,
      circularUrl: link,
      applicationUrl: null,
      pdfUrl: /\.pdf(\?|$)/i.test(link) ? link : null,
      rawText: description,
      rawPublicationDate: pubDate,
      rawStartDate: null,
      rawEndDate: null,
      fetchedAt,
    });
  });

  return candidates;
}

/**
 * Route scraping to the configured strategy (static, playwright, rss, api) with robots.txt compliance.
 */
export async function scrapeSource(
  source: SourceConfig,
  options: ScrapeSourceOptions = {},
): Promise<RawJobCandidate[]> {
  const {
    respectRobotsTxt = true,
    userAgent = 'BDGovernmentJobRadar/1.0 (+https://github.com/TanzimSQA/bd-government-job-radar)',
  } = options;

  if (respectRobotsTxt && !options.allowLocalhost) {
    const allowed = await checkRobotsAllowed(source.url, userAgent);
    if (!allowed) {
      throw new Error(`Disallowed by robots.txt for ${source.url}`);
    }
  }

  logger.info('Scraping source', { sourceId: source.id, strategy: source.strategy, url: source.url });

  switch (source.strategy) {
    case 'playwright':
      return scrapeDynamicSource(source, options);
    case 'rss':
      return scrapeRssSource(source, options);
    case 'static':
    default:
      return scrapeStaticSource(source, options);
  }
}
