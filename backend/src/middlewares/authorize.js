import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { timingSafeEqualHex } from '../utils/crypto.js';

export function requireRole(...allowedRoles) {
  return function roleMiddleware(req, _res, next) {
    if (!req.auth) {
      return next(AppError.unauthorized('Authentication required.'));
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        AppError.forbidden('You do not have permission to access this resource.', 'FORBIDDEN')
      );
    }
    return next();
  };
}

export function requireOpsSecret(req, _res, next) {
  const provided = req.headers['x-ops-secret'];
  if (typeof provided !== 'string' || !timingSafeEqualHex(provided, env.opsProvisioningSecret)) {
    return next(AppError.forbidden('Invalid operations provisioning credentials.', 'FORBIDDEN'));
  }
  return next();
}
