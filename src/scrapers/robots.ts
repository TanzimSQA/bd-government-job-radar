import { logger } from '../utils/logger.js';

interface RobotsRule {
  disallow: string[];
  allow: string[];
}

const cache = new Map<string, { rules: RobotsRule; fetchedAt: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

function parseRobotsTxt(content: string): RobotsRule {
  const lines = content.split(/\r?\n/);
  const rules: RobotsRule = { disallow: [], allow: [] };
  let appliesToUs = false;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const sep = line.indexOf(':');
    if (sep === -1) continue;

    const directive = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();

    if (directive === 'user-agent') {
      appliesToUs = value === '*' || value.toLowerCase().includes('bdgovernmentjobradar');
      continue;
    }
    if (!appliesToUs || !value) continue;

    if (directive === 'disallow') rules.disallow.push(value);
    if (directive === 'allow') rules.allow.push(value);
  }

  return rules;
}

export function isPathAllowed(pathname: string, rules: RobotsRule): boolean {
  let matchedAllowLen = -1;
  let matchedDisallowLen = -1;

  for (const rule of rules.allow) {
    if (pathname.startsWith(rule) && rule.length > matchedAllowLen) {
      matchedAllowLen = rule.length;
    }
  }
  for (const rule of rules.disallow) {
    if (pathname.startsWith(rule) && rule.length > matchedDisallowLen) {
      matchedDisallowLen = rule.length;
    }
  }

  if (matchedDisallowLen === -1) return true;
  return matchedAllowLen >= matchedDisallowLen;
}

/**
 * Check robots.txt politely. If robots.txt is unreachable (404/network error), defaults to allowed.
 */
export async function checkRobotsAllowed(
  targetUrl: string,
  userAgent: string,
  timeoutMs = 8000,
): Promise<boolean> {
  try {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    const cached = cache.get(origin);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return isPathAllowed(parsed.pathname, cached.rules);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${origin}/robots.txt`, {
        headers: { 'User-Agent': userAgent },
        signal: controller.signal,
      });
      if (!response.ok) {
        const empty: RobotsRule = { disallow: [], allow: [] };
        cache.set(origin, { rules: empty, fetchedAt: Date.now() });
        return true;
      }
      const text = await response.text();
      const rules = parseRobotsTxt(text);
      cache.set(origin, { rules, fetchedAt: Date.now() });
      return isPathAllowed(parsed.pathname, rules);
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    logger.debug('robots.txt check skipped due to error', {
      targetUrl,
      error: error instanceof Error ? error.message : String(error),
    });
    return true;
  }
}

export function clearRobotsCache(): void {
  cache.clear();
}
