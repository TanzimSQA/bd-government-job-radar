const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
];

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
]);

/**
 * Validate external URL is strictly http/https and not pointing at private/local hosts (SSRF guard).
 */
export function isSafeHttpUrl(rawUrl: string, allowLocalhost = false): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (!allowLocalhost && PRIVATE_HOST_PATTERNS.some((p) => p.test(parsed.hostname))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolve a potentially relative href against a base URL and validate it.
 */
export function resolveUrl(href: string, baseUrl: string, allowLocalhost = false): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('data:')
  ) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl).toString();
    return isSafeHttpUrl(resolved, allowLocalhost) ? resolved : null;
  } catch {
    return null;
  }
}

/**
 * Normalize a URL for reliable duplicate detection.
 */
export function normalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    for (const param of [...u.searchParams.keys()]) {
      if (TRACKING_PARAMS.has(param.toLowerCase())) {
        u.searchParams.delete(param);
      }
    }
    u.searchParams.sort();
    let pathname = u.pathname.replace(/\/+$/, '');
    if (!pathname) pathname = '/';
    u.pathname = pathname;
    return u.toString();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}
