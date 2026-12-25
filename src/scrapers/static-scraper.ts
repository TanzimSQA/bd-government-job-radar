import * as cheerio from 'cheerio';
import type { RawJobCandidate, SourceConfig } from '../types.js';
import { cleanUnicodeText } from '../parsers/bangla-numerals.js';
import { isLikelyJobCircular } from '../extractors/job-extractor.js';
import { resolveUrl } from '../utils/url.js';
import { nowIso } from '../utils/time.js';
import { fetchHtmlWithRetry } from './http-fetcher.js';

export interface ParseHtmlOptions {
  allowLocalhost?: boolean;
  filterJobKeywords?: boolean;
}

/**
 * Parse raw HTML from a government listing page into RawJobCandidate items using Cheerio.
 */
export function parseListingHtml(
  html: string,
  pageUrl: string,
  source: SourceConfig,
  options: ParseHtmlOptions = {},
): { candidates: RawJobCandidate[]; nextPageUrl: string | null } {
  const { allowLocalhost = false, filterJobKeywords = true } = options;
  const $ = cheerio.load(html);
  const candidates: RawJobCandidate[] = [];
  const seenUrls = new Set<string>();
  const fetchedAt = nowIso();

  const itemSelector = source.selectors?.item || 'table tr, ul li, article, .card, .notice, a[href$=".pdf"]';
  const titleSelector = source.selectors?.title || 'h2, h3, h4, .title, a';
  const linkSelector = source.selectors?.link || 'a[href]';
  const pdfSelector = source.selectors?.pdf || 'a[href$=".pdf"], a[href*=".pdf?"]';

  const elements = $(itemSelector).toArray();

  for (const el of elements) {
    const $el = $(el);
    const rawText = cleanUnicodeText($el.text());
    if (!rawText || rawText.length < 6) continue;

    // Locate primary link
    let href: string | undefined;
    if ($el.is('a[href]')) {
      href = $el.attr('href');
    } else {
      href = $el.find(linkSelector).first().attr('href');
    }

    const circularUrl = href ? resolveUrl(href, pageUrl, allowLocalhost) : null;
    if (!circularUrl) continue;

    // Extract title cleanly
    let title = '';
    if ($el.is('a')) {
      title = cleanUnicodeText($el.text());
    } else {
      title = cleanUnicodeText($el.find(titleSelector).first().text());
    }
    if (!title || title.length < 5) {
      title = rawText.slice(0, 180);
    }

    // Extract PDF link if present
    let pdfUrl: string | null = null;
    const pdfHref = $el.is('a[href$=".pdf"], a[href*=".pdf?"]')
      ? $el.attr('href')
      : $el.find(pdfSelector).first().attr('href');
    if (pdfHref) {
      pdfUrl = resolveUrl(pdfHref, pageUrl, allowLocalhost);
    } else if (/\.pdf(\?|$)/i.test(circularUrl)) {
      pdfUrl = circularUrl;
    }

    // Check job relevance
    if (filterJobKeywords && !isLikelyJobCircular(`${title} ${rawText}`, circularUrl)) {
      continue;
    }

    if (seenUrls.has(circularUrl)) continue;
    seenUrls.add(circularUrl);

    // Detect Teletalk/online apply URL if distinct from circular
    let applicationUrl: string | null = null;
    const allLinks = $el.find('a[href]').toArray();
    for (const a of allLinks) {
      const aText = cleanUnicodeText($(a).text()).toLowerCase();
      const aHref = $(a).attr('href');
      if (!aHref) continue;
      if (aText.includes('apply') || aText.includes('আবেদন') || aHref.includes('teletalk.com.bd')) {
        const resolvedApply = resolveUrl(aHref, pageUrl, allowLocalhost);
        if (resolvedApply) {
          applicationUrl = resolvedApply;
          break;
        }
      }
    }

    const dateText = source.selectors?.date
      ? cleanUnicodeText($el.find(source.selectors.date).text()) || null
      : null;

    candidates.push({
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.url,
      organization: source.name,
      title: title.slice(0, 220),
      circularTitle: title.slice(0, 260),
      circularUrl,
      applicationUrl,
      pdfUrl,
      rawText: [rawText, dateText].filter(Boolean).join(' | ').slice(0, 1200),
      rawPublicationDate: null,
      rawStartDate: null,
      rawEndDate: null,
      fetchedAt,
    });
  }

  // Optional pagination link
  let nextPageUrl: string | null = null;
  if (source.selectors?.nextPage) {
    const nextHref = $(source.selectors.nextPage).first().attr('href');
    if (nextHref) {
      nextPageUrl = resolveUrl(nextHref, pageUrl, allowLocalhost);
    }
  }

  return { candidates, nextPageUrl };
}

export async function scrapeStaticSource(
  source: SourceConfig,
  options: {
    timeoutMs?: number;
    maxRetries?: number;
    userAgent?: string;
    maxPages?: number;
    allowLocalhost?: boolean;
  } = {},
): Promise<RawJobCandidate[]> {
  const maxPages = Math.min(source.maxPages, options.maxPages ?? source.maxPages);
  const allCandidates: RawJobCandidate[] = [];
  const seenPageUrls = new Set<string>();
  let currentUrl: string | null = source.url;

  for (let page = 1; page <= maxPages && currentUrl; page++) {
    if (seenPageUrls.has(currentUrl)) break;
    seenPageUrls.add(currentUrl);

    const html = await fetchHtmlWithRetry(currentUrl, {
      timeoutMs: options.timeoutMs,
      maxRetries: options.maxRetries,
      userAgent: options.userAgent,
      allowLocalhost: options.allowLocalhost,
    });

    const { candidates, nextPageUrl } = parseListingHtml(html, currentUrl, source, {
      allowLocalhost: options.allowLocalhost,
    });
    allCandidates.push(...candidates);
    currentUrl = nextPageUrl;
  }

  return allCandidates;
}
