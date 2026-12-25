import fs from 'node:fs';
import path from 'node:path';

/**
 * Create a timestamped backup copy of the SQLite database file and keep the latest N backups.
 */
export function backupSqliteDatabase(dbPath: string, maxBackups = 7): string | null {
  const resolved = path.resolve(dbPath);
  if (!fs.existsSync(resolved)) return null;

  const backupDir = path.join(path.dirname(resolved), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(backupDir, `jobs-${stamp}.sqlite`);
  fs.copyFileSync(resolved, backupFile);

  const files = fs
    .readdirSync(backupDir)
    .filter((f) => f.startsWith('jobs-') && f.endsWith('.sqlite'))
    .sort()
    .reverse();

  for (const oldFile of files.slice(maxBackups)) {
    fs.unlinkSync(path.join(backupDir, oldFile));
  }

  return backupFile;
}
