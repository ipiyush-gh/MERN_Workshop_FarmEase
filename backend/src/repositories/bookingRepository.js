import { env } from '../config/env.js';
import { ACTIVE_BOOKING_STATES } from '../constants/enums.js';
import { BookingModel } from '../models/Booking.js';
import { memoryDb } from './memoryStore.js';
import { assertTenantContext } from './tenantGuard.js';
import { sessionOpts } from './txManager.js';

function isMemory() {
  return env.dbDriver === 'memory';
}

export const bookingRepository = {
  async findById(ctx, bookingId, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return (
        memoryDb.collections.bookings.find((b) => b.tenantId === tenantId && b.id === bookingId) ||
        null
      );
    }
    return BookingModel.findOne({ tenantId, id: bookingId }, null, sessionOpts(tx)).lean();
  },

  async findByIdForFarmer(ctx, bookingId, farmerId) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return (
        memoryDb.collections.bookings.find(
          (b) => b.tenantId === tenantId && b.id === bookingId && b.farmerId === farmerId
        ) || null
      );
    }
    return BookingModel.findOne({ tenantId, id: bookingId, farmerId }).lean();
  },

  async findByIdempotencyKey(ctx, farmerId, idempotencyKey, tx) {
    const tenantId = assertTenantContext(ctx);
    if (!idempotencyKey) return null;
    if (isMemory()) {
      return (
        memoryDb.collections.bookings.find(
          (b) =>
            b.tenantId === tenantId &&
            b.farmerId === farmerId &&
            b.idempotencyKey === idempotencyKey
        ) || null
      );
    }
    return BookingModel.findOne(
      { tenantId, farmerId, idempotencyKey },
      null,
      sessionOpts(tx)
    ).lean();
  },

  async findActiveForFarmerCentreDate(ctx, farmerId, centreId, dateKey, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return (
        memoryDb.collections.bookings.find(
          (b) =>
            b.tenantId === tenantId &&
            b.farmerId === farmerId &&
            b.centreId === centreId &&
            b.dateKey === dateKey &&
            ACTIVE_BOOKING_STATES.includes(b.state)
        ) || null
      );
    }
    return BookingModel.findOne(
      {
        tenantId,
        farmerId,
        centreId,
        dateKey,
        state: { $in: ACTIVE_BOOKING_STATES },
      },
      null,
      sessionOpts(tx)
    ).lean();
  },

  async countForCentreDate(ctx, centreId, dateKey, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.bookings.filter(
        (b) => b.tenantId === tenantId && b.centreId === centreId && b.dateKey === dateKey
      ).length;
    }
    return BookingModel.countDocuments({ tenantId, centreId, dateKey }, sessionOpts(tx));
  },

  async createBooking(ctx, bookingData, tx) {
    const tenantId = assertTenantContext(ctx);
    const payload = { ...bookingData, tenantId };
    if (isMemory()) {
      if (memoryDb.collections.bookings.some((b) => b.token === payload.token)) {
        const err = new Error('Duplicate token');
        err.code = 11000;
        throw err;
      }
      memoryDb.collections.bookings.unshift(payload);
      return { ...payload };
    }
    const [created] = await BookingModel.create([payload], sessionOpts(tx));
    return created.toObject();
  },

  /**
   * Optimistically transitions a booking/queue entry only if current state & version match.
   */
  async transitionWithVersion(ctx, { bookingId, expectedVersion, allowedStates, updates }, tx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      const idx = memoryDb.collections.bookings.findIndex(
        (b) =>
          b.tenantId === tenantId &&
          b.id === bookingId &&
          b.version === expectedVersion &&
          allowedStates.includes(b.state)
      );
      if (idx < 0) return null;
      const updated = {
        ...memoryDb.collections.bookings[idx],
        ...updates,
        version: expectedVersion + 1,
      };
      memoryDb.collections.bookings[idx] = updated;
      return { ...updated };
    }

    return BookingModel.findOneAndUpdate(
      {
        tenantId,
        id: bookingId,
        version: expectedVersion,
        state: { $in: allowedStates },
      },
      {
        $set: updates,
        $inc: { version: 1 },
      },
      { new: true, ...sessionOpts(tx) }
    ).lean();
  },

  async findByFarmer(ctx, farmerId) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.bookings
        .filter((b) => b.tenantId === tenantId && b.farmerId === farmerId)
        .sort((a, b) => new Date(b.createdAtIso) - new Date(a.createdAtIso));
    }
    return BookingModel.find({ tenantId, farmerId }).sort({ createdAtIso: -1 }).lean();
  },

  async findCentreQueueByDate(ctx, centreId, dateKey) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.bookings
        .filter(
          (b) => b.tenantId === tenantId && b.centreId === centreId && b.dateKey === dateKey
        )
        .sort((a, b) => a.token.localeCompare(b.token));
    }
    return BookingModel.find({ tenantId, centreId, dateKey }).sort({ token: 1 }).lean();
  },

  async findAllForTenant(ctx) {
    const tenantId = assertTenantContext(ctx);
    if (isMemory()) {
      return memoryDb.collections.bookings.filter((b) => b.tenantId === tenantId);
    }
    return BookingModel.find({ tenantId }).lean();
  },
};
