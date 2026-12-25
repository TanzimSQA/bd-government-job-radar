# Architecture Overview

```text
config/sources.json
        │
        ▼
SourceRegistry ──► ScraperEngine (Static Cheerio | Playwright Chromium | RSS)
                        │   ├─ robots.txt checker
                        │   ├─ SSRF & HTTP retry guard
                        │   └─ Anti-bot detection (skip responsibly)
                        ▼
                 PDF Parser (pdf-parse, size-limited)
                        │
                        ▼
             JobExtractor + Bangla/English DateParser
                        │
                        ▼
          DeadlineMonitor (Asia/Dhaka timezone)
                        │
                        ▼
        JobRepository (SQLite WAL | PostgreSQL Adapter)
                        │
          ┌─────────────┴─────────────┐
          ▼                           ▼
  NotificationEngine           Dashboard Snapshot
  (Telegram Bot API)     (dashboard/public/data/radar-data.json)
```
