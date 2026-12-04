import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const adminController = {
  listPayments: asyncHandler(async (req, res) => {
    const data = await adminService.listPayments({
      auth: req.auth,
      ...req.validated,
    });
    return sendSuccess(res, 200, data);
  }),

  verifyPayment: asyncHandler(async (req, res) => {
    const result = await adminService.verifyPaymentPaid({
      auth: req.auth,
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 200, { payment: result.payment });
  }),

  listAuditEvents: asyncHandler(async (req, res) => {
    const data = await adminService.listAuditEvents({
      auth: req.auth,
      ...req.validated,
    });
    return sendSuccess(res, 200, data);
  }),
};
