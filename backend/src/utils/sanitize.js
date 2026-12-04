import { AppError } from './AppError.js';

/**
 * Rejects MongoDB operator injection keys ($prefix or dotted paths) on untrusted input.
 */
export function assertNoUnsafeKeys(value, pathPrefix = '') {
  if (value === null || value === undefined) return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoUnsafeKeys(item, `${pathPrefix}[${idx}]`));
    return;
  }
  if (typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        throw AppError.badRequest('Invalid input key detected.', [
          { field: pathPrefix ? `${pathPrefix}.${key}` : key, message: 'Unsafe key is not allowed.' },
        ]);
      }
      assertNoUnsafeKeys(val, pathPrefix ? `${pathPrefix}.${key}` : key);
    }
  }
}

export function isNonEmptyString(value, min = 1, max = 500) {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
}
