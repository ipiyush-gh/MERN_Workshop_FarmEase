import mongoose from 'mongoose';
import { PAYMENT_STATUS, QUALITY_GRADES } from '../constants/enums.js';

const paymentSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true },
    procurementId: { type: String, required: true },
    recordNumber: { type: String, required: true },
    token: { type: String, required: true },
    bookingId: { type: String, required: true },
    farmerId: { type: String, required: true },
    farmerName: { type: String, required: true },
    centreId: { type: String, required: true },
    centreName: { type: String, required: true },
    dateKey: { type: String, required: true },
    dateLabel: { type: String, required: true },
    commodity: { type: String, required: true },
    quantityQtl: { type: Number, required: true },
    qualityGrade: { type: String, enum: QUALITY_GRADES, required: true },
    completedBy: { type: String, required: true },
    status: { type: String, enum: Object.values(PAYMENT_STATUS), default: PAYMENT_STATUS.PENDING },
    evidenceRef: { type: String },
    verifiedBy: { type: String },
    verifiedAt: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
    createdAtIso: { type: Date, required: true, default: Date.now },
    updatedAtIso: { type: Date, required: true, default: Date.now },
    version: { type: Number, required: true, default: 1, min: 1 },
  },
  { versionKey: false, collection: 'payments' }
);

paymentSchema.index({ tenantId: 1, id: 1 }, { unique: true });
paymentSchema.index({ tenantId: 1, procurementId: 1 }, { unique: true });
paymentSchema.index({ tenantId: 1, centreId: 1, status: 1, dateKey: 1 });
paymentSchema.index({ tenantId: 1, farmerId: 1 });

export function toPublicPayment(doc) {
  if (!doc) return null;
  const p = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: p.id,
    tenantId: p.tenantId,
    procurementId: p.procurementId,
    recordNumber: p.recordNumber,
    token: p.token,
    bookingId: p.bookingId,
    farmerId: p.farmerId,
    farmerName: p.farmerName,
    centreId: p.centreId,
    centreName: p.centreName,
    dateKey: p.dateKey,
    dateLabel: p.dateLabel,
    commodity: p.commodity,
    quantityQtl: p.quantityQtl,
    qualityGrade: p.qualityGrade,
    completedBy: p.completedBy,
    status: p.status,
    ...(p.evidenceRef ? { evidenceRef: p.evidenceRef } : {}),
    ...(p.verifiedBy ? { verifiedBy: p.verifiedBy } : {}),
    ...(p.verifiedAt ? { verifiedAt: p.verifiedAt } : {}),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    version: p.version,
  };
}

export const PaymentModel = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
