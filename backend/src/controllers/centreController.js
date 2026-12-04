import { centreService } from '../services/centreService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const centreController = {
  listCentres: asyncHandler(async (req, res) => {
    const centres = await centreService.listCentres({ auth: req.auth });
    return sendSuccess(res, 200, { centres });
  }),

  listSlots: asyncHandler(async (req, res) => {
    const dateKey = typeof req.query.dateKey === 'string' ? req.query.dateKey.trim() : undefined;
    const result = await centreService.listSlotsForCentre({
      auth: req.auth,
      centreId: req.params.centreId,
      dateKey,
    });
    return sendSuccess(res, 200, result);
  }),

  upsertSlot: asyncHandler(async (req, res) => {
    const slot = await centreService.upsertSlot(req.validated);
    return sendSuccess(res, 200, { slot });
  }),
};
