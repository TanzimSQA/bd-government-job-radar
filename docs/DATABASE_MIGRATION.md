# Database Migration Guide (SQLite → PostgreSQL)

## Local Development (Default)

Uses Node.js built-in `node:sqlite` (`DatabaseSync`) with WAL mode at `./data/jobs.sqlite`. Automatic backups are stored in `./data/backups/` (latest 7 kept).

## Production / GitHub Actions Persistence

GitHub-hosted runners are temporary. To keep full circular history and notification deduplication across scheduled 2-hour runs:

1. Provision a free-tier managed PostgreSQL database (Neon, Supabase, Aiven, or Railway).
2. Add its connection string as a GitHub Actions secret named `DATABASE_URL`.
3. The workflow `.github/workflows/job-monitor.yml` automatically detects `DATABASE_URL` and sets `DB_DRIVER=postgres`.
4. Tables (`jobs`, `job_history`, `notifications`, `source_health`, `monitoring_runs`, `schema_migrations`) are created idempotently on first run via `npm run migrate`.
