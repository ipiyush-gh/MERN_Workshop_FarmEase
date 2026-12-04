import { queueService } from '../services/queueService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const queueController = {
  getDailyQueue: asyncHandler(async (req, res) => {
    const dateKey = typeof req.query.dateKey === 'string' ? req.query.dateKey.trim() : undefined;
    const data = await queueService.getDailyQueue({ auth: req.auth, dateKey });
    return sendSuccess(res, 200, data);
  }),

  callEntry: asyncHandler(async (req, res) => {
    const data = await queueService.callEntry({
      auth: req.auth,
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 200, data);
  }),

  startEntry: asyncHandler(async (req, res) => {
    const data = await queueService.startEntry({
      auth: req.auth,
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 200, data);
  }),

  skipEntry: asyncHandler(async (req, res) => {
    const data = await queueService.skipEntry({
      auth: req.auth,
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 200, data);
  }),

  completeProcurement: asyncHandler(async (req, res) => {
    const data = await queueService.completeProcurement({
      auth: req.auth,
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 201, data);
  }),

  listProcurements: asyncHandler(async (req, res) => {
    const procurements = await queueService.listProcurements({ auth: req.auth });
    return sendSuccess(res, 200, { procurements });
  }),
};
