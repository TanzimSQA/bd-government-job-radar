export const APP_TIMEZONE = 'Asia/Dhaka';

export const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export const BANGLA_MONTHS: Record<string, number> = {
  'জানুয়ারি': 1,
  'জানুয়ারি': 1,
  'জানুয়ারী': 1,
  'জানুয়ারী': 1,
  'জানু': 1,
  'ফেব্রুয়ারি': 2,
  'ফেব্রুয়ারি': 2,
  'ফেব্রুয়ারী': 2,
  'ফেব্রুয়ারী': 2,
  'ফেব্রু': 2,
  'মার্চ': 3,
  'এপ্রিল': 4,
  'মে': 5,
  'জুন': 6,
  'জুলাই': 7,
  'আগস্ট': 8,
  'আগষ্ট': 8,
  'সেপ্টেম্বর': 9,
  'সেপ্টে': 9,
  'অক্টোবর': 10,
  'অক্টো': 10,
  'নভেম্বর': 11,
  'নভে': 11,
  'ডিসেম্বর': 12,
  'ডিসে': 12,
};

export const ENGLISH_MONTHS: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

export const JOB_KEYWORDS_EN = [
  'job circular',
  'recruitment',
  'vacancy',
  'vacancies',
  'career',
  'circular',
  'apply online',
  'application',
  'notice for recruitment',
  'hiring',
  'appointment',
  'bcs',
  'non-cadre',
  'officer',
  'assistant',
  'constable',
  'sub-inspector',
  'commission',
];

export const JOB_KEYWORDS_BN = [
  'নিয়োগ',
  'নিয়োগ',
  'বিজ্ঞপ্তি',
  'চাকরি',
  'পদ',
  'পদে',
  'আবেদন',
  'শূন্যপদ',
  'জনবল',
  'সংশোধনী বিজ্ঞপ্তি',
  'নিয়োগ বিজ্ঞপ্তি',
  'নিয়োগ বিজ্ঞপ্তি',
  'কার্যক্রম',
  'প্রার্থীদের',
];

export const DEADLINE_REMINDER_THRESHOLDS: ReadonlyArray<{
  days: number;
  type: 'deadline_7d' | 'deadline_3d' | 'deadline_1d' | 'deadline_today';
  label: string;
}> = [
  { days: 7, type: 'deadline_7d', label: '7 days' },
  { days: 3, type: 'deadline_3d', label: '3 days' },
  { days: 1, type: 'deadline_1d', label: '1 day' },
  { days: 0, type: 'deadline_today', label: 'Today' },
];
