import { AppError } from '../utils/AppError.js';
import { timingSafeEqualHex } from '../utils/crypto.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function requireCsrf(req, _res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }
  const headerToken = req.headers['x-csrf-token'];
  const expectedToken = req.auth?.csrfToken;

  if (
    !expectedToken ||
    typeof headerToken !== 'string' ||
    !timingSafeEqualHex(headerToken, expectedToken)
  ) {
    return next(AppError.forbidden('Invalid or missing CSRF token.', 'CSRF_INVALID'));
  }

  return next();
}
