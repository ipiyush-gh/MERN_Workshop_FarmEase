import { Router } from 'express';
import { ROLES } from '../constants/enums.js';
import { queueController } from '../controllers/queueController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/authorize.js';
import { requireCsrf } from '../middlewares/csrfProtection.js';
import { validateRequest } from '../middlewares/validate.js';
import {
  validateCompleteProcurement,
  validateQueueTransition,
  validateSkipQueue,
} from '../validators/queueValidator.js';

const router = Router();

router.use(authenticate, requireRole(ROLES.OFFICER), requireCsrf);

router.get('/queue', validateRequest(), queueController.getDailyQueue);
router.post(
  '/queue/:bookingId/call',
  validateRequest(validateQueueTransition),
  queueController.callEntry
);
router.post(
  '/queue/:bookingId/start',
  validateRequest(validateQueueTransition),
  queueController.startEntry
);
router.post(
  '/queue/:bookingId/skip',
  validateRequest(validateSkipQueue),
  queueController.skipEntry
);
router.post(
  '/queue/:bookingId/complete',
  validateRequest(validateCompleteProcurement),
  queueController.completeProcurement
);

export default router;
