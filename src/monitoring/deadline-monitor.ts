import { DEADLINE_REMINDER_THRESHOLDS } from '../config/constants.js';
import type { ApplicationStatus, JobRecord, NotificationType } from '../types.js';
import { diffDaysFromIso, getLocalDateString } from '../utils/time.js';

export interface DeadlineEvaluation {
  status: ApplicationStatus;
  daysRemaining: number | null;
  reminderType: Exclude<NotificationType, 'new_circular' | 'deadline_changed' | 'summary'> | null;
  isExpired: boolean;
}

/**
 * Evaluate a job's application lifecycle using Asia/Dhaka date math.
 */
export function evaluateJobDeadline(
  job: Pick<JobRecord, 'applicationStartDate' | 'applicationEndDate'>,
  referenceDateIso: string = getLocalDateString(),
): DeadlineEvaluation {
  const { applicationStartDate, applicationEndDate } = job;

  if (!applicationEndDate) {
    return {
      status: 'unknown',
      daysRemaining: null,
      reminderType: null,
      isExpired: false,
    };
  }

  const daysRemaining = diffDaysFromIso(applicationEndDate, referenceDateIso);
  if (daysRemaining === null) {
    return {
      status: 'unknown',
      daysRemaining: null,
      reminderType: null,
      isExpired: false,
    };
  }

  if (daysRemaining < 0) {
    return {
      status: 'expired',
      daysRemaining,
      reminderType: null,
      isExpired: true,
    };
  }

  if (applicationStartDate) {
    const daysUntilStart = diffDaysFromIso(applicationStartDate, referenceDateIso);
    if (daysUntilStart !== null && daysUntilStart > 0) {
      return {
        status: 'upcoming',
        daysRemaining,
        reminderType: null,
        isExpired: false,
      };
    }
  }

  const thresholdMatch = DEADLINE_REMINDER_THRESHOLDS.find((t) => daysRemaining === t.days) ?? null;

  if (daysRemaining === 0) {
    return {
      status: 'closing_today',
      daysRemaining,
      reminderType: 'deadline_today',
      isExpired: false,
    };
  }

  if (daysRemaining <= 7) {
    return {
      status: 'closing_soon',
      daysRemaining,
      reminderType: thresholdMatch?.type ?? null,
      isExpired: false,
    };
  }

  return {
    status: 'open',
    daysRemaining,
    reminderType: null,
    isExpired: false,
  };
}
