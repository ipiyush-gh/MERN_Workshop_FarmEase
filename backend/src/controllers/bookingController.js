import { bookingService } from '../services/bookingService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const bookingController = {
  listMyBookings: asyncHandler(async (req, res) => {
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const data = await bookingService.listMyBookings({ auth: req.auth, filter });
    return sendSuccess(res, 200, data);
  }),

  getMyBooking: asyncHandler(async (req, res) => {
    const data = await bookingService.getMyBookingById({
      auth: req.auth,
      bookingId: req.params.bookingId,
    });
    return sendSuccess(res, 200, data);
  }),

  createBooking: asyncHandler(async (req, res) => {
    const result = await bookingService.bookSlot({
      auth: req.auth,
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, result.replayed ? 200 : 201, {
      booking: result.booking,
      slot: result.slot,
    });
  }),

  postponeBooking: asyncHandler(async (req, res) => {
    const result = await bookingService.postponeBooking({
      auth: req.auth,
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 200, {
      replacementBooking: result.replacementBooking,
      supersededBooking: result.supersededBooking,
    });
  }),
};
