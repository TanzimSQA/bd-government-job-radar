# BD Government Job Radar 🇧🇩

Automated Playwright-powered **Bangladesh Government Job Circular Monitoring, Deadline Tracking, and Telegram Notification System** with **GitHub Actions CI/CD** (runs every 2 hours, 24/7).

![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue)
![Node.js](https://img.shields.io/badge/Node.js-24%20LTS-green)
![Playwright](https://img.shields.io/badge/Playwright-Automation-2EAD33)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

## Features

- **Multi-Source Official Registry (`config/sources.json`):** Monitors 14 official Bangladesh government portals including Teletalk Alljobs, National Job Portal (`jobs.gov.bd`), BPSC, Bangladesh Bank e-Recruitment, Bangladesh Police, Join Bangladesh Army, DGHS, DGFP, DSHE, MOPA, DU, BUET, and SKH.
- **Modular Scraping Engine:** Static HTML (`Cheerio`), dynamic JS-rendered pages (`Playwright` Chromium with pagination), RSS feeds, and PDF circular text extraction (`pdf-parse`).
- **Bangla & English Date Parsing:** Converts Bangla numerals/months (e.g., `১৫ জানুয়ারি ২০২৭` → `2027-01-15`) and English dates into standardized ISO format while preserving original displayed text. Never guesses missing or invalid dates.
- **Duplicate Detection & History:** Normalized URLs + SHA-256 content fingerprints, change history log, and automatic deadline-change alerts.
- **Deadline Monitoring (`Asia/Dhaka`):** Tracks upcoming/open/closing soon/closing today/expired circulars and sends reminders at 7 days, 3 days, 1 day, and closing day.
- **Telegram Bot & Commands:** Supports `/start`, `/help`, `/latest`, `/today`, `/upcoming`, `/closing`, `/expired`, `/search`, `/stats`, and `/sources`.
- **Database Architecture:** Built-in zero-dependency SQLite (WAL mode via `node:sqlite`) locally with a PostgreSQL repository adapter (`DB_DRIVER=postgres`) for persistent cloud/GitHub Actions deployments.
- **React + TypeScript Dashboard:** Responsive dark/light dashboard reading exported JSON snapshots (zero fake statistics, zero exposed secrets).
- **Responsible Scraping:** Respects `robots.txt`, rate limits, strict HTTP timeouts, SSRF guards, and skips anti-bot/CAPTCHA pages without bypassing protections.

## Quick Start

```bash
git clone https://github.com/TanzimSQA/bd-government-job-radar.git
cd bd-government-job-radar
npm install
npx playwright install chromium
cp .env.example .env
```

### Run Commands

```bash
# Typecheck, build & test
npm run typecheck
npm run build
npm test
npm run test:e2e

# Database migration & health check
npm run migrate
npm run health

# Dry-run monitoring (no Telegram messages sent)
npm run monitor:dry

# Real monitoring cycle (requires TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID)
npm run monitor

# Start interactive Telegram command bot listener
npm run bot

# Run React Dashboard locally
npm run export:dashboard
npm run dashboard:install
npm run dashboard:dev
```

## GitHub Actions Automation

Workflow `.github/workflows/job-monitor.yml` runs every **2 hours** (`0 */2 * * *` UTC) and supports manual `workflow_dispatch`.

### Required GitHub Secrets

Configure in **Settings → Secrets and variables → Actions**:

| Secret | Required | Purpose |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | Yes (for live alerts) | Bot token from `@BotFather` |
| `TELEGRAM_CHAT_ID` | Yes (for live alerts) | Recipient chat/channel ID |
| `DATABASE_URL` | Recommended for CI | PostgreSQL connection string for cross-run persistence |

> **Important:** GitHub-hosted runners are ephemeral. Configure a hosted PostgreSQL database (e.g., Neon, Supabase, Railway) in `DATABASE_URL` so job records and notification deduplication persist between scheduled runs.

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md)
- [Telegram Bot Setup](docs/TELEGRAM_SETUP.md)
- [Database Migration Guide](docs/DATABASE_MIGRATION.md)

## Security

- Never commit `.env` files, bot tokens, chat IDs, or database credentials.
- All logs automatically redact bot tokens and sensitive keys.
- All URLs are validated for `http:`/`https:` and private-host SSRF protection.

## License

MIT © 2026 [Tanzim Rahman (TanzimSQA)](https://github.com/TanzimSQA)
