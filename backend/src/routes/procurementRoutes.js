import { Router } from 'express';
import { ROLES } from '../constants/enums.js';
import { queueController } from '../controllers/queueController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate, requireRole(ROLES.FARMER, ROLES.OFFICER, ROLES.ADMIN));

router.get('/', validateRequest(), queueController.listProcurements);

export default router;
