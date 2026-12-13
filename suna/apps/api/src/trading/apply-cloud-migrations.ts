import fs from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from '../shared/db';
import { logger } from '../lib/logger';

async function runMigrations() {
  const migrationsDir = path.resolve(import.meta.dirname, '../../../../packages/db/drizzle');
  logger.info('[CloudMigration] Reading migrations from', { migrationsDir });

  const files = ['20261210150000_trading_schema_unification.sql'];

  for (const file of files) {
    const fullPath = path.join(migrationsDir, file);
    if (!fs.existsSync(fullPath)) {
      logger.error(`[CloudMigration] File not found: ${file}`);
      continue;
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    logger.info(`[CloudMigration] Applying ${file}...`);
    try {
      await db.execute(sql.raw(content));
      logger.info(`[CloudMigration] SUCCESS: ${file} applied.`);
    } catch (err) {
      logger.error(`[CloudMigration] ERROR in ${file}`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  try {
    await db.execute(sql.raw(`
      GRANT ALL ON ALL TABLES IN SCHEMA trading TO authenticated, service_role;
      GRANT SELECT ON ALL TABLES IN SCHEMA trading TO anon;
      ALTER DEFAULT PRIVILEGES IN SCHEMA trading GRANT ALL ON TABLES TO service_role, authenticated;
      ALTER DEFAULT PRIVILEGES IN SCHEMA trading GRANT SELECT ON TABLES TO anon;
    `));
    logger.info('[CloudMigration] SUCCESS: Privileges granted.');
  } catch (err) {
    logger.error('[CloudMigration] Error granting privileges', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  logger.info('[CloudMigration] All authorized cloud migrations finished.');
  process.exit(0);
}

runMigrations().catch((err) => {
  logger.error('[CloudMigration] Fatal error', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
