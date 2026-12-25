import type { SourceConfig, SourceHealth } from '../types.js';
import { nowIso } from '../utils/time.js';

export function computeNextSourceHealth(
  source: SourceConfig,
  previous: SourceHealth | undefined,
  result: { ok: boolean; itemsFound: number; error?: string },
): SourceHealth {
  const ts = nowIso();
  const prevFailures = previous?.consecutiveFailures ?? 0;
  const prevTotal = previous?.totalJobsDiscovered ?? 0;

  if (result.ok) {
    return {
      sourceId: source.id,
      sourceName: source.name,
      url: source.url,
      category: source.category,
      strategy: source.strategy,
      active: source.active,
      lastSuccessfulCheck: ts,
      lastAttemptedCheck: ts,
      lastError: null,
      consecutiveFailures: 0,
      totalJobsDiscovered: prevTotal + result.itemsFound,
      reliabilityStatus: 'healthy',
    };
  }

  const nextFailures = prevFailures + 1;
  return {
    sourceId: source.id,
    sourceName: source.name,
    url: source.url,
    category: source.category,
    strategy: source.strategy,
    active: source.active,
    lastSuccessfulCheck: previous?.lastSuccessfulCheck ?? null,
    lastAttemptedCheck: ts,
    lastError: result.error ?? 'Unknown error',
    consecutiveFailures: nextFailures,
    totalJobsDiscovered: prevTotal,
    reliabilityStatus: nextFailures >= 3 ? 'unavailable' : 'degraded',
  };
}
