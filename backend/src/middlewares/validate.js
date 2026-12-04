import { assertNoUnsafeKeys } from '../utils/sanitize.js';

export function validateRequest(validatorFn) {
  return function validationMiddleware(req, _res, next) {
    try {
      assertNoUnsafeKeys(req.body, 'body');
      assertNoUnsafeKeys(req.query, 'query');
      assertNoUnsafeKeys(req.params, 'params');

      if (validatorFn) {
        req.validated = validatorFn(req);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
