import { Router } from 'express';
import { getDatabaseHealth } from '../config/database.js';
import { formatNowIST } from '../utils/istTime.js';
import { sendSuccess } from '../utils/response.js';
import adminRoutes from './adminRoutes.js';
import { createAuthRouter } from './authRoutes.js';
import bookingRoutes from './bookingRoutes.js';
import centreRoutes from './centreRoutes.js';
import officerRoutes from './officerRoutes.js';
import opsRoutes from './opsRoutes.js';
import procurementRoutes from './procurementRoutes.js';

export function createApiV1Router({ authLimiter } = {}) {
  const router = Router();

  router.get('/health', (_req, res) => {
    return sendSuccess(res, 200, {
      status: 'ok',
      db: getDatabaseHealth(),
      uptimeSec: Math.floor(process.uptime()),
      timestampIST: formatNowIST(),
    });
  });

  router.use('/auth', createAuthRouter({ authLimiter }));
  router.use('/centres', centreRoutes);
  router.use('/bookings', bookingRoutes);
  router.use('/officer', officerRoutes);
  router.use('/procurements', procurementRoutes);
  router.use('/admin', adminRoutes);
  router.use('/ops', opsRoutes);

  return router;
}
