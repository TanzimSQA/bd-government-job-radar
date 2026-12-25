import { APP_TIMEZONE } from '../config/constants.js';

/**
 * Return current date as YYYY-MM-DD in Asia/Dhaka timezone (or provided timezone).
 */
export function getLocalDateString(date: Date = new Date(), timeZone: string = APP_TIMEZONE): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Return ISO timestamp string representing the current instant.
 */
export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Format an ISO timestamp in readable Asia/Dhaka format.
 */
export function formatDhakaDateTime(isoString: string | null): string {
  if (!isoString) return 'N/A';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date) + ' BST';
}

/**
 * Validate YYYY-MM-DD calendar date (prevents Feb 30, month 13, etc.).
 */
export function isValidIsoDate(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Build a valid YYYY-MM-DD string or return null if invalid.
 */
export function toIsoDate(year: number, month: number, day: number): string | null {
  const fullYear = year < 100 ? 2000 + year : year;
  const iso = `${String(fullYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}

/**
 * Calculate difference in whole calendar days: target - reference.
 * Positive => target is in the future. Zero => today. Negative => expired.
 */
export function diffDaysFromIso(targetIso: string, referenceIso: string = getLocalDateString()): number | null {
  if (!isValidIsoDate(targetIso) || !isValidIsoDate(referenceIso)) return null;
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [ry, rm, rd] = referenceIso.split('-').map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const refMs = Date.UTC(ry, rm - 1, rd);
  return Math.round((targetMs - refMs) / 86_400_000);
}
