import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { scrapeDynamicSource } from '../../src/scrapers/dynamic-scraper.js';
import { buildJobRecord } from '../../src/extractors/job-extractor.js';
import { extractTextFromPdfBuffer } from '../../src/parsers/pdf-parser.js';

const FIXTURE_HTML = fs.readFileSync(
  path.resolve(process.cwd(), 'tests/fixtures/sample-portal.html'),
  'utf8',
);

test('Playwright dynamic scraper extracts Bangla & English fictional circulars', async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(FIXTURE_HTML);
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const url = `http://127.0.0.1:${port}/`;

  try {
    const candidates = await scrapeDynamicSource(
      {
        id: 'fixture-portal',
        name: '[FICTIONAL] Test Govt Portal',
        url,
        category: 'central_portal',
        strategy: 'playwright',
        active: true,
        priority: 1,
        language: 'mixed',
        rateLimitMs: 0,
        maxPages: 1,
        selectors: {
          item: '.notice-item',
          title: 'a',
          link: 'a[href]',
          pdf: 'a[href$=".pdf"]',
        },
      },
      { allowLocalhost: true, timeoutMs: 15000 },
    );

    expect(candidates).toHaveLength(2);

    const bnJob = buildJobRecord(candidates[0]);
    expect(bnJob.applicationStartDate).toBe('2027-01-15');
    expect(bnJob.applicationEndDate).toBe('2027-02-15');
    expect(bnJob.applicationUrl).toContain('teletalk.com.bd');

    const enJob = buildJobRecord(candidates[1]);
    expect(enJob.applicationStartDate).toBe('2027-01-10');
    expect(enJob.applicationEndDate).toBe('2027-02-10');
    expect(enJob.pdfUrl).toContain('.pdf');
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test('PDF parser extracts text from a real Playwright-generated PDF circular', async ({ page }) => {
  await page.setContent(`
    <html>
      <body style="font-family: sans-serif; padding: 32px;">
        <h1>Fictional Government Job Circular</h1>
        <p>Position: Assistant Programmer (Grade-9)</p>
        <p>Total Vacancies: 25</p>
        <p>Application starts: 15 January 2027</p>
        <p>Application Deadline: 15 February 2027</p>
      </body>
    </html>
  `);

  const pdfBuffer = await page.pdf({ format: 'A4' });
  const parsed = await extractTextFromPdfBuffer(pdfBuffer);

  expect(parsed.pageCount).toBe(1);
  expect(parsed.text).toContain('Assistant Programmer');
  expect(parsed.text).toContain('15 February 2027');
});
