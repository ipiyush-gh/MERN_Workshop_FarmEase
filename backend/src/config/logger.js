import { env } from './env.js';

const LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'otp',
  'code',
  'codehash',
  'token',
  'tokenhash',
  'sessiontoken',
  'csrftoken',
  'cookie',
  'authorization',
  'secret',
  'apikey',
]);

export function redactMetadata(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactMetadata(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactMetadata(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function writeLog(level, message, meta = {}) {
  const currentThreshold = LEVELS[env.logLevel] ?? LEVELS.info;
  if ((LEVELS[level] ?? LEVELS.info) > currentThreshold) return;

  const record = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...redactMetadata(meta),
  };

  const line = JSON.stringify(record);
  if (level === 'error') {
    console.error(line);
  } else {
    console.log(line);
  }
}

export const logger = Object.freeze({
  error: (msg, meta) => writeLog('error', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  info: (msg, meta) => writeLog('info', msg, meta),
  debug: (msg, meta) => writeLog('debug', msg, meta),
});
