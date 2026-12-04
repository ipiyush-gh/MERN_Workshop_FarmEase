import mongoose from 'mongoose';
import { ACTIVE_BOOKING_STATES, QUEUE_STATES } from '../constants/enums.js';

const bookingSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true },
    token: { type: String, required: true },
    farmerId: { type: String, required: true },
    farmerName: { type: String, required: true },
    centreId: { type: String, required: true },
    centreName: { type: String, required: true },
    slotId: { type: String, required: true },
    dateKey: { type: String, required: true },
    dateLabel: { type: String, required: true },
    slotWindow: { type: String, required: true },
    gate: { type: String, required: true },
    state: { type: String, enum: Object.values(QUEUE_STATES), default: QUEUE_STATES.WAITING },
    version: { type: Number, required: true, default: 1, min: 1 },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
    createdAtIso: { type: Date, required: true, default: Date.now },
    updatedAtIso: { type: Date, required: true, default: Date.now },
    calledAt: { type: String },
    startedAt: { type: String },
    completedAt: { type: String },
    skippedAt: { type: String },
    skipReason: { type: String },
    supersededByToken: { type: String },
    supersedesToken: { type: String },
    procurementId: { type: String },
    paymentId: { type: String },
    idempotencyKey: { type: String },
  },
  { versionKey: false, collection: 'bookings' }
);

bookingSchema.index({ tenantId: 1, id: 1 }, { unique: true });
bookingSchema.index({ token: 1 }, { unique: true });
bookingSchema.index(
  { tenantId: 1, farmerId: 1, centreId: 1, dateKey: 1 },
  {
    unique: true,
    partialFilterExpression: { state: { $in: ACTIVE_BOOKING_STATES } },
  }
);
bookingSchema.index(
  { tenantId: 1, farmerId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);
bookingSchema.index({ tenantId: 1, centreId: 1, dateKey: 1, state: 1, token: 1 });
bookingSchema.index({ tenantId: 1, farmerId: 1, createdAtIso: -1 });

export function toPublicBooking(doc) {
  if (!doc) return null;
  const b = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: b.id,
    tenantId: b.tenantId,
    token: b.token,
    farmerId: b.farmerId,
    farmerName: b.farmerName,
    centreId: b.centreId,
    centreName: b.centreName,
    slotId: b.slotId,
    dateKey: b.dateKey,
    dateLabel: b.dateLabel,
    slotWindow: b.slotWindow,
    gate: b.gate,
    state: b.state,
    version: b.version,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
    ...(b.calledAt ? { calledAt: b.calledAt } : {}),
    ...(b.startedAt ? { startedAt: b.startedAt } : {}),
    ...(b.completedAt ? { completedAt: b.completedAt } : {}),
    ...(b.skippedAt ? { skippedAt: b.skippedAt } : {}),
    ...(b.skipReason ? { skipReason: b.skipReason } : {}),
    ...(b.supersededByToken ? { supersededByToken: b.supersededByToken } : {}),
    ...(b.supersedesToken ? { supersedesToken: b.supersedesToken } : {}),
    ...(b.procurementId ? { procurementId: b.procurementId } : {}),
    ...(b.paymentId ? { paymentId: b.paymentId } : {}),
  };
}

export const BookingModel = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
