import { Router } from 'express';
import { ROLES } from '../constants/enums.js';
import { bookingController } from '../controllers/bookingController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/authorize.js';
import { requireCsrf } from '../middlewares/csrfProtection.js';
import { validateRequest } from '../middlewares/validate.js';
import {
  validateCreateBooking,
  validatePostponeBooking,
} from '../validators/bookingValidator.js';

const router = Router();

router.use(authenticate, requireRole(ROLES.FARMER), requireCsrf);

router.get('/me', validateRequest(), bookingController.listMyBookings);
router.get('/:bookingId', validateRequest(), bookingController.getMyBooking);
router.post('/', validateRequest(validateCreateBooking), bookingController.createBooking);
router.post(
  '/:bookingId/postpone',
  validateRequest(validatePostponeBooking),
  bookingController.postponeBooking
);

export default router;
