import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env, validateProductionEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { startOutboxPoller } from './jobs/outboxWorker.js';
import { seedPilotData } from './scripts/seedData.js';
import { createApp } from './app.js';

validateProductionEnv();

async function startServer() {
  await connectDatabase();

  if (env.dbDriver === 'memory') {
    await seedPilotData();
  }

  const app = createApp();
  const stopWorker = env.runEmbeddedWorker ? startOutboxPoller() : null;

  const server = app.listen(env.port, '0.0.0.0', () => {
    logger.info('FarmEase API server listening', {
      port: env.port,
      env: env.nodeEnv,
      dbDriver: env.dbDriver,
    });
  });

  const shutdown = async (signal) => {
    logger.info('Shutting down API server', { signal });
    if (stopWorker) stopWorker();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  logger.error('Failed to start FarmEase API server', { error: err?.message });
  process.exit(1);
});
