import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parseCsv(value, fallback) {
  if (!value) return fallback;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const dbDriver = process.env.DB_DRIVER || (nodeEnv === 'test' ? 'memory' : 'mongoose');

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: parsePositiveInt(process.env.PORT, 4000),
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  corsOrigins: parseCsv(process.env.CORS_ORIGIN, ['http://localhost:3000', 'http://localhost:5173']),
  dbDriver,
  mongodbUri: process.env.MONGODB_URI || '',
  sessionSecret: process.env.SESSION_SECRET || 'dev-session-secret-replace-in-production-32ch',
  opsProvisioningSecret:
    process.env.OPS_PROVISIONING_SECRET || 'dev-ops-provisioning-secret-replace-in-prod',
  sessionIdleMinutes: parsePositiveInt(process.env.SESSION_IDLE_MINUTES, 30),
  sessionTtlHours: parsePositiveInt(process.env.SESSION_TTL_HOURS, 12),
  outboxPollIntervalMs: parsePositiveInt(process.env.OUTBOX_POLL_INTERVAL_MS, 2000),
  runEmbeddedWorker: process.env.RUN_EMBEDDED_WORKER !== 'false',
  logLevel: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'error' : 'info'),
});

export function validateProductionEnv() {
  if (!env.isProduction) return;
  const required = ['MONGODB_URI', 'SESSION_SECRET', 'OPS_PROVISIONING_SECRET'];
  for (const key of required) {
    if (!process.env[key] || process.env[key].startsWith('change-me')) {
      throw new Error(`Missing or insecure production environment variable: ${key}`);
    }
  }
  if (env.sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters in production.');
  }
  if (env.dbDriver !== 'mongoose') throw new Error('Production requires DB_DRIVER=mongoose.');
}
