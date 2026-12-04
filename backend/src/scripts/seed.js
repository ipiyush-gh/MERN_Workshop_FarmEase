import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { seedPilotData } from './seedData.js';

async function main() {
  await connectDatabase();
  await seedPilotData();
  logger.info('FarmEase pilot seed completed');
  await disconnectDatabase();
}

main().catch((err) => {
  logger.error('Seed failed', { error: err?.message });
  process.exit(1);
});
