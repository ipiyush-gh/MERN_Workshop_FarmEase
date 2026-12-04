import { Router } from 'express';
import { ROLES } from '../constants/enums.js';
import { centreController } from '../controllers/centreController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validate.js';

const router = Router();

router.use(authenticate, requireRole(ROLES.FARMER, ROLES.OFFICER, ROLES.ADMIN));

router.get('/', validateRequest(), centreController.listCentres);
router.get('/:centreId/slots', validateRequest(), centreController.listSlots);

export default router;
