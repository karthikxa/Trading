import { sql } from 'drizzle-orm';
import { db } from '../shared/db';
import { logger } from '../lib/logger';

async function main() {
  const rows = await db.execute(sql`select * from trading.bot_messages limit 1`);
  logger.info('[query_one_row]', { rows });
}

main().catch((err) => {
  logger.error('[query_one_row] error', { error: err instanceof Error ? err.message : String(err) });
});
