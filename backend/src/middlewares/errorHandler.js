import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(req, _res, next) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found.`));
}

export function errorHandler(err, req, res, _next) {
  const requestId = res.locals.requestId || req.requestId || 'req-unknown';

  let normalized = err;

  if (err instanceof SyntaxError && 'body' in err) {
    normalized = AppError.badRequest('Malformed JSON request body.');
  } else if (err?.name === 'ValidationError' && err?.errors) {
    const fieldErrors = Object.values(err.errors).map((e) => ({
      field: e.path || 'unknown',
      message: e.message,
    }));
    normalized = AppError.badRequest('Validation failed.', fieldErrors);
  } else if (err?.code === 11000) {
    normalized = AppError.conflict('Duplicate resource conflict.', 'CONFLICT');
  } else if (!(err instanceof AppError)) {
    logger.error('Unhandled server error', {
      requestId,
      errorName: err?.name,
      errorMessage: err?.message,
      stack: env.isProduction ? undefined : err?.stack,
    });
    normalized = new AppError(500, 'INTERNAL_ERROR', 'An unexpected internal error occurred.');
  }

  if (normalized.statusCode >= 500) {
    logger.error('Server error response', {
      requestId,
      code: normalized.code,
      statusCode: normalized.statusCode,
    });
  }

  return res.status(normalized.statusCode).json({
    success: false,
    message: normalized.message,
    code: normalized.code,
    errors: normalized.errors || [],
    requestId,
  });
}
