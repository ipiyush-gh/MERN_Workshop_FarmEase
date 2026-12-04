export class AppError extends Error {
  constructor(statusCode, code, message, errors = []) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.isOperational = true;
  }

  static badRequest(message, errors = [], code = 'VALIDATION_ERROR') {
    return new AppError(400, code, message, errors);
  }

  static unauthorized(message = 'Authentication required.', code = 'UNAUTHORIZED') {
    return new AppError(401, code, message);
  }

  static forbidden(message = 'You do not have permission to perform this action.', code = 'FORBIDDEN') {
    return new AppError(403, code, message);
  }

  static notFound(message = 'Requested resource was not found.', code = 'NOT_FOUND') {
    return new AppError(404, code, message);
  }

  static conflict(message, code = 'CONFLICT') {
    return new AppError(409, code, message);
  }

  static gone(message, code = 'OTP_EXPIRED') {
    return new AppError(410, code, message);
  }

  static tooManyRequests(message, code = 'RATE_LIMITED') {
    return new AppError(429, code, message);
  }
}
