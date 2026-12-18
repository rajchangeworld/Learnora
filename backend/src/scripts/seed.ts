/**
 * Idempotent reference-data seed. Safe to run repeatedly:
 *   npm run seed
 *
 * Upserts by natural key (code / slug) and never overwrites fields an admin
 * has changed after the first insert ($setOnInsert for board details).
 */
import { env } from '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../lib/logger.js';
import { seedReferenceData } from './seedReferenceData.js';

async function main() {
  await connectDatabase(env.MONGODB_URI);
  const summary = await seedReferenceData();
  logger.info('Seed complete', summary);
  await disconnectDatabase();
}

main().catch(async (err) => {
  logger.error('Seed failed', { error: err instanceof Error ? err.message : String(err) });
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
