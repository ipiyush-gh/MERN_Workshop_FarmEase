import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let connected = false;

export async function connectDatabase() {
  if (env.dbDriver === 'memory') {
    connected = true;
    logger.info('Database initialized in memory driver mode');
    return { mode: 'memory' };
  }

  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is required when DB_DRIVER=mongoose');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(env.mongodbUri, {
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
    readPreference: 'primary',
  });

  connected = true;
  logger.info('Connected to MongoDB', { dbName: mongoose.connection.name });
  return { mode: 'mongoose' };
}

export async function disconnectDatabase() {
  if (env.dbDriver === 'mongoose' && mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  connected = false;
}

export function getDatabaseHealth() {
  if (env.dbDriver === 'memory') {
    return connected ? 'connected (memory)' : 'disconnected';
  }
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}
