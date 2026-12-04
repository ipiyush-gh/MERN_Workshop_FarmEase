import { logger } from '../config/logger.js';
import { generateId } from '../utils/crypto.js';

export function requestContextMiddleware(req, res, next) {
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && /^[A-Za-z0-9\-_]{6,64}$/.test(incomingId)
      ? incomingId
      : generateId('req').slice(0, 16);

  req.requestId = requestId;
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    logger.info('HTTP request completed', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      actorId: req.auth?.userId,
      role: req.auth?.role,
      tenantId: req.auth?.tenantId,
    });
  });

  next();
}
