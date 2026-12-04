import mongoose from 'mongoose';
import { QUALITY_GRADES } from '../constants/enums.js';

const procurementSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true },
    recordNumber: { type: String, required: true },
    bookingId: { type: String, required: true },
    token: { type: String, required: true },
    farmerId: { type: String, required: true },
    farmerName: { type: String, required: true },
    centreId: { type: String, required: true },
    centreName: { type: String, required: true },
    dateKey: { type: String, required: true },
    dateLabel: { type: String, required: true },
    commodity: { type: String, required: true },
    quantityQtl: { type: Number, required: true, min: 0.1 },
    qualityGrade: { type: String, enum: QUALITY_GRADES, required: true },
    moisturePct: { type: Number, min: 1, max: 40 },
    officerId: { type: String, required: true },
    officerName: { type: String, required: true },
    completedAt: { type: String, required: true },
    notes: { type: String },
    createdAtIso: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false, collection: 'procurements' }
);

procurementSchema.index({ tenantId: 1, id: 1 }, { unique: true });
procurementSchema.index({ tenantId: 1, bookingId: 1 }, { unique: true });
procurementSchema.index({ tenantId: 1, recordNumber: 1 }, { unique: true });
procurementSchema.index({ tenantId: 1, centreId: 1, dateKey: 1 });
procurementSchema.index({ tenantId: 1, farmerId: 1 });

export function toPublicProcurement(doc) {
  if (!doc) return null;
  const p = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: p.id,
    tenantId: p.tenantId,
    recordNumber: p.recordNumber,
    bookingId: p.bookingId,
    token: p.token,
    farmerId: p.farmerId,
    farmerName: p.farmerName,
    centreId: p.centreId,
    centreName: p.centreName,
    dateKey: p.dateKey,
    dateLabel: p.dateLabel,
    commodity: p.commodity,
    quantityQtl: p.quantityQtl,
    qualityGrade: p.qualityGrade,
    ...(p.moisturePct !== undefined && p.moisturePct !== null ? { moisturePct: p.moisturePct } : {}),
    officerId: p.officerId,
    officerName: p.officerName,
    completedAt: p.completedAt,
    ...(p.notes ? { notes: p.notes } : {}),
  };
}

export const ProcurementModel =
  mongoose.models.Procurement || mongoose.model('Procurement', procurementSchema);
