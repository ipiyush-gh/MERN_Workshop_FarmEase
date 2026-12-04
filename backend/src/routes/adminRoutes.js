import { Router } from 'express';
import { ROLES } from '../constants/enums.js';
import { adminController } from '../controllers/adminController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/authorize.js';
import { requireCsrf } from '../middlewares/csrfProtection.js';
import { validateRequest } from '../middlewares/validate.js';
import {
  validateAdminPaymentsQuery,
  validateAuditQuery,
  validateVerifyPayment,
} from '../validators/adminValidator.js';

const router = Router();

router.use(authenticate, requireRole(ROLES.ADMIN), requireCsrf);

router.get('/payments', validateRequest(validateAdminPaymentsQuery), adminController.listPayments);
router.post(
  '/payments/:paymentId/verify',
  validateRequest(validateVerifyPayment),
  adminController.verifyPayment
);
router.get('/audit-events', validateRequest(validateAuditQuery), adminController.listAuditEvents);

export default router;
