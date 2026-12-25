export const SQLITE_MIGRATION_V1 = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  normalized_url TEXT NOT NULL UNIQUE,
  source_id TEXT NOT NULL,
  source_website TEXT NOT NULL,
  organization TEXT NOT NULL,
  job_title TEXT NOT NULL,
  circular_title TEXT NOT NULL,
  publication_date TEXT,
  publication_date_raw TEXT,
  application_start_date TEXT,
  application_start_date_raw TEXT,
  application_end_date TEXT,
  application_end_date_raw TEXT,
  application_status TEXT NOT NULL DEFAULT 'unknown',
  total_vacancies TEXT,
  education_requirements TEXT,
  age_requirements TEXT,
  salary_grade TEXT,
  application_fee TEXT,
  official_circular_url TEXT NOT NULL,
  application_url TEXT,
  pdf_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'needs_review',
  discovered_at TEXT NOT NULL,
  last_updated_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  previous_end_date TEXT,
  raw_snippet TEXT
);

CREATE INDEX IF NOT EXISTS idx_jobs_fingerprint ON jobs(fingerprint);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(application_status);
CREATE INDEX IF NOT EXISTS idx_jobs_end_date ON jobs(application_end_date);
CREATE INDEX IF NOT EXISTS idx_jobs_source_id ON jobs(source_id);
CREATE INDEX IF NOT EXISTS idx_jobs_discovered_at ON jobs(discovered_at);

CREATE TABLE IF NOT EXISTS job_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL,
  change_type TEXT NOT NULL,
  old_end_date TEXT,
  new_end_date TEXT,
  changed_at TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL,
  type TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'telegram',
  status TEXT NOT NULL,
  message_hash TEXT NOT NULL,
  error_message TEXT,
  sent_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_lookup ON notifications(job_id, type, status);
CREATE INDEX IF NOT EXISTS idx_notifications_hash ON notifications(message_hash);

CREATE TABLE IF NOT EXISTS source_health (
  source_id TEXT PRIMARY KEY,
  source_name TEXT NOT NULL,
  url TEXT NOT NULL,
  category TEXT NOT NULL,
  strategy TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  last_successful_check TEXT,
  last_attempted_check TEXT,
  last_error TEXT,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  total_jobs_discovered INTEGER NOT NULL DEFAULT 0,
  reliability_status TEXT NOT NULL DEFAULT 'untested'
);

CREATE TABLE IF NOT EXISTS monitoring_runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  sources_checked INTEGER NOT NULL,
  sources_succeeded INTEGER NOT NULL,
  sources_failed INTEGER NOT NULL,
  new_circulars INTEGER NOT NULL,
  updated_circulars INTEGER NOT NULL,
  deadline_changes INTEGER NOT NULL,
  duplicates_skipped INTEGER NOT NULL,
  notifications_sent INTEGER NOT NULL,
  notifications_failed INTEGER NOT NULL,
  status TEXT NOT NULL,
  errors_json TEXT NOT NULL DEFAULT '[]'
);
`;

export const POSTGRES_MIGRATION_V1 = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  normalized_url TEXT NOT NULL UNIQUE,
  source_id TEXT NOT NULL,
  source_website TEXT NOT NULL,
  organization TEXT NOT NULL,
  job_title TEXT NOT NULL,
  circular_title TEXT NOT NULL,
  publication_date TEXT,
  publication_date_raw TEXT,
  application_start_date TEXT,
  application_start_date_raw TEXT,
  application_end_date TEXT,
  application_end_date_raw TEXT,
  application_status TEXT NOT NULL DEFAULT 'unknown',
  total_vacancies TEXT,
  education_requirements TEXT,
  age_requirements TEXT,
  salary_grade TEXT,
  application_fee TEXT,
  official_circular_url TEXT NOT NULL,
  application_url TEXT,
  pdf_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'needs_review',
  discovered_at TEXT NOT NULL,
  last_updated_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  previous_end_date TEXT,
  raw_snippet TEXT
);

CREATE INDEX IF NOT EXISTS idx_jobs_fingerprint ON jobs(fingerprint);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(application_status);
CREATE INDEX IF NOT EXISTS idx_jobs_end_date ON jobs(application_end_date);
CREATE INDEX IF NOT EXISTS idx_jobs_source_id ON jobs(source_id);

CREATE TABLE IF NOT EXISTS job_history (
  id SERIAL PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  change_type TEXT NOT NULL,
  old_end_date TEXT,
  new_end_date TEXT,
  changed_at TEXT NOT NULL,
  snapshot_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  job_id TEXT NOT NULL,
  type TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'telegram',
  status TEXT NOT NULL,
  message_hash TEXT NOT NULL,
  error_message TEXT,
  sent_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_lookup ON notifications(job_id, type, status);

CREATE TABLE IF NOT EXISTS source_health (
  source_id TEXT PRIMARY KEY,
  source_name TEXT NOT NULL,
  url TEXT NOT NULL,
  category TEXT NOT NULL,
  strategy TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_successful_check TEXT,
  last_attempted_check TEXT,
  last_error TEXT,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  total_jobs_discovered INTEGER NOT NULL DEFAULT 0,
  reliability_status TEXT NOT NULL DEFAULT 'untested'
);

CREATE TABLE IF NOT EXISTS monitoring_runs (
  id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  sources_checked INTEGER NOT NULL,
  sources_succeeded INTEGER NOT NULL,
  sources_failed INTEGER NOT NULL,
  new_circulars INTEGER NOT NULL,
  updated_circulars INTEGER NOT NULL,
  deadline_changes INTEGER NOT NULL,
  duplicates_skipped INTEGER NOT NULL,
  notifications_sent INTEGER NOT NULL,
  notifications_failed INTEGER NOT NULL,
  status TEXT NOT NULL,
  errors_json TEXT NOT NULL DEFAULT '[]'
);
`;
