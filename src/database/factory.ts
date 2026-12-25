import type { AppEnv } from '../config/env.js';
import { SqliteJobRepository } from './sqlite-repository.js';
import { PostgresJobRepository } from './postgres-repository.js';
import type { JobRepository } from './types.js';

export function createRepository(env: Pick<AppEnv, 'DB_DRIVER' | 'SQLITE_DB_PATH' | 'DATABASE_URL'>): JobRepository {
  if (env.DB_DRIVER === 'postgres') {
    return new PostgresJobRepository(env.DATABASE_URL || '');
  }
  return new SqliteJobRepository(env.SQLITE_DB_PATH);
}
