import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { validateProductionEnv } from '../config/env.js';
import { logger } from '../config/logger.js';
import { startOutboxPoller } from './outboxWorker.js';

validateProductionEnv();

async function main() {
  await connectDatabase();
  const stopPoller = startOutboxPoller();
  logger.info('Standalone FarmEase outbox worker started');

  const shutdown = async (signal) => {
    logger.info('Worker shutting down', { signal });
    stopPoller();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error('Fatal worker startup error', { error: err?.message });
  process.exit(1);
});
