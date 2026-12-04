import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireCsrf } from '../middlewares/csrfProtection.js';
import { authRateLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validate.js';
import {
  validateLogin,
  validateRegister,
  validateResendOtp,
  validateVerifyOtp,
} from '../validators/authValidator.js';

export function createAuthRouter({ authLimiter = authRateLimiter } = {}) {
  const router = Router();

  router.get('/csrf', authController.getCsrf);
  router.post('/register', authLimiter, validateRequest(validateRegister), authController.register);
  router.post('/verify-otp', authLimiter, validateRequest(validateVerifyOtp), authController.verifyOtp);
  router.post('/resend-otp', authLimiter, validateRequest(validateResendOtp), authController.resendOtp);
  router.post('/login', authLimiter, validateRequest(validateLogin), authController.login);

  router.get('/me', authenticate, authController.me);
  router.post('/logout', authenticate, requireCsrf, authController.logout);

  return router;
}
