import crypto from 'node:crypto';
import { normalizeUrl } from './url.js';

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function normalizeTextForHash(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim();
}

/**
 * Generate a deterministic job ID derived from normalized URL and title.
 */
export function generateJobId(circularUrl: string, organization: string, title: string): string {
  const norm = normalizeUrl(circularUrl);
  const hash = sha256(`${norm}|${normalizeTextForHash(organization)}|${normalizeTextForHash(title)}`);
  return `bdjob_${hash.slice(0, 16)}`;
}

/**
 * Generate a content fingerprint for duplicate detection across mirror links or reposts.
 */
export function generateContentFingerprint(
  organization: string,
  title: string,
  normalizedCircularUrl: string,
  endDate: string | null,
): string {
  const payload = [
    normalizeTextForHash(organization),
    normalizeTextForHash(title),
    normalizedCircularUrl,
    endDate ?? 'no-deadline',
  ].join('|');
  return sha256(payload);
}

/**
 * Generate a stable hash for notification deduplication.
 */
export function generateMessageHash(jobId: string, type: string, extra = ''): string {
  return sha256(`${jobId}|${type}|${extra}`).slice(0, 24);
}
