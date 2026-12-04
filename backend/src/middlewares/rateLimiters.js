import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function createLimitHandler(code, message) {
  return (req, res) => {
    res.status(429).json({
      success: false,
      message,
      code,
      errors: [],
      requestId: res.locals.requestId || req.requestId || 'req-unknown',
    });
  };
}

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 1000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createLimitHandler('RATE_LIMITED', 'Too many requests. Please slow down and try again.'),
});

export function createAuthRateLimiter(maxPerWindow = env.isTest ? 500 : 15) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: maxPerWindow,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return `${req.ip}:${email}`;
    },
    handler: createLimitHandler(
      'RATE_LIMITED',
      'Too many authentication attempts. Please wait before trying again.'
    ),
  });
}

export const authRateLimiter = createAuthRateLimiter();
