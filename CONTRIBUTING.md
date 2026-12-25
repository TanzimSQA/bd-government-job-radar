# Contributing to BD Government Job Radar

Contributions are welcome, especially adding new **official** Bangladesh government recruitment sources, improving Bangla/English date extraction, and expanding automated test coverage.

## Guidelines

1. **Official Sources Only:** Only add domains belonging to official government bodies (`.gov.bd`, `.teletalk.com.bd`, `.ac.bd`, `.org.bd`, `.mil.bd`).
2. **Respect Rate Limits & Robots.txt:** Never bypass CAPTCHAs, authentication, or anti-bot protections.
3. **Zero Fabricated Data:** Test fixtures must be clearly marked as fictional in `tests/fixtures/`.
4. **No Secrets:** Never commit `.env`, Telegram bot tokens, chat IDs, or database credentials.

## Adding a New Source

Add an entry to `config/sources.json` with:

- `id`: Unique kebab-case identifier.
- `name`: Official organization or portal name.
- `url`: Official listing/notice page URL.
- `category`: One of `central_portal`, `bpsc`, `ministry`, `directorate`, `university`, `hospital`, `education`, `police`, `armed_forces`, `bank`, `teletalk`, `statutory`.
- `strategy`: `static`, `playwright`, `rss`, or `api`.
- `active`: `true` or `false`.
- `selectors`: Optional CSS selectors for listing links, titles, dates, PDF links, and pagination.

## Running Verification Locally

```bash
npm run typecheck
npm test
npm run test:e2e
npm run build
```
