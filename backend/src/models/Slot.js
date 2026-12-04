import mongoose from 'mongoose';
import { SLOT_STATUS } from '../constants/enums.js';

const slotSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true },
    centreId: { type: String, required: true },
    dateKey: { type: String, required: true },
    dateLabel: { type: String, required: true },
    dateShortLabel: { type: String, required: true },
    dateShortLabelMr: { type: String, required: true },
    windowLabel: { type: String, required: true },
    startTimeMinutes: { type: Number, default: 540 },
    endTimeMinutes: { type: Number, default: 660 },
    weighbridge: { type: String, required: true },
    weighbridgeMr: { type: String, required: true },
    capacity: { type: Number, required: true, min: 1 },
    bookedCount: { type: Number, required: true, default: 0, min: 0 },
    status: { type: String, enum: Object.values(SLOT_STATUS), default: SLOT_STATUS.OPEN },
  },
  { timestamps: true, versionKey: false, collection: 'slots' }
);

slotSchema.index({ tenantId: 1, id: 1 }, { unique: true });
slotSchema.index({ tenantId: 1, centreId: 1, dateKey: 1 });
slotSchema.index(
  { tenantId: 1, centreId: 1, dateKey: 1, windowLabel: 1, weighbridge: 1 },
  { unique: true }
);

export function toPublicSlot(doc) {
  if (!doc) return null;
  const s = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: s.id,
    tenantId: s.tenantId,
    centreId: s.centreId,
    dateKey: s.dateKey,
    dateLabel: s.dateLabel,
    dateShortLabel: s.dateShortLabel,
    dateShortLabelMr: s.dateShortLabelMr,
    windowLabel: s.windowLabel,
    weighbridge: s.weighbridge,
    weighbridgeMr: s.weighbridgeMr,
    capacity: s.capacity,
    bookedCount: s.bookedCount,
    status: s.status,
  };
}

export const SlotModel = mongoose.models.Slot || mongoose.model('Slot', slotSchema);
