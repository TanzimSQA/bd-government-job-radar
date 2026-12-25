import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const EnvSchema = z.object({
  TZ: z.string().default('Asia/Dhaka'),
  DB_DRIVER: z.enum(['sqlite', 'postgres']).default('sqlite'),
  SQLITE_DB_PATH: z.string().default('./data/jobs.sqlite'),
  DATABASE_URL: z.string().optional().default(''),
  TELEGRAM_BOT_TOKEN: z.string().optional().default(''),
  TELEGRAM_CHAT_ID: z.string().optional().default(''),
  TELEGRAM_ALLOWED_CHAT_IDS: z.string().optional().default(''),
  TELEGRAM_HEARTBEAT_ENABLED: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v.toLowerCase() === 'true'),
  TELEGRAM_DRY_RUN: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v.toLowerCase() === 'true'),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().max(120000).default(25000),
  MAX_RETRIES: z.coerce.number().int().min(0).max(6).default(3),
  RATE_LIMIT_DELAY_MS: z.coerce.number().int().min(0).max(30000).default(1500),
  RESPECT_ROBOTS_TXT: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false'),
  MAX_PAGES_PER_SOURCE: z.coerce.number().int().min(1).max(20).default(3),
  PDF_DOWNLOAD_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  ENABLE_PDF_PARSING: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false'),
  USER_AGENT: z
    .string()
    .default('BDGovernmentJobRadar/1.0 (+https://github.com/TanzimSQA/bd-government-job-radar)'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  REPORTS_DIR: z.string().default('./reports'),
  SOURCES_CONFIG_PATH: z.string().default('./config/sources.json'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

let cachedEnv: AppEnv | null = null;

export function loadEnv(overrides?: Partial<Record<string, string | undefined>>): AppEnv {
  if (overrides) {
    return EnvSchema.parse({ ...process.env, ...overrides });
  }
  if (!cachedEnv) {
    cachedEnv = EnvSchema.parse(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
