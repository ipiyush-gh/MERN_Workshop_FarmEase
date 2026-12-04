import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { centreController } from '../controllers/centreController.js';
import { requireOpsSecret } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validate.js';
import { validateProvisionStaff } from '../validators/authValidator.js';
import { validateUpsertSlot } from '../validators/bookingValidator.js';

const router = Router();

router.use(requireOpsSecret);

router.post('/staff', validateRequest(validateProvisionStaff), authController.provisionStaff);
router.post('/slots', validateRequest(validateUpsertSlot), centreController.upsertSlot);

export default router;
