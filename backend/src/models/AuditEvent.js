import mongoose from 'mongoose';
import { AUDIT_CATEGORIES, ROLES } from '../constants/enums.js';

const auditEventSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, enum: [...Object.values(ROLES), 'system'], required: true },
    centreId: { type: String },
    action: { type: String, required: true },
    category: { type: String, enum: Object.values(AUDIT_CATEGORIES), required: true },
    targetId: { type: String, required: true },
    previousState: { type: String },
    newState: { type: String },
    reasonOrRef: { type: String },
    timestamp: { type: String, required: true },
    timestampIso: { type: Date, required: true, default: Date.now },
    requestId: { type: String, required: true },
    outcome: { type: String, enum: ['Success', 'Rejected'], required: true },
  },
  { versionKey: false, collection: 'audit_events' }
);

auditEventSchema.index({ tenantId: 1, id: 1 }, { unique: true });
auditEventSchema.index({ tenantId: 1, timestampIso: -1 });
auditEventSchema.index({ tenantId: 1, category: 1, timestampIso: -1 });

export function toPublicAuditEvent(doc) {
  if (!doc) return null;
  const e = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: e.id,
    tenantId: e.tenantId,
    actorId: e.actorId,
    actorName: e.actorName,
    actorRole: e.actorRole,
    ...(e.centreId ? { centreId: e.centreId } : {}),
    action: e.action,
    category: e.category,
    targetId: e.targetId,
    ...(e.previousState ? { previousState: e.previousState } : {}),
    ...(e.newState ? { newState: e.newState } : {}),
    ...(e.reasonOrRef ? { reasonOrRef: e.reasonOrRef } : {}),
    timestamp: e.timestamp,
    requestId: e.requestId,
    outcome: e.outcome,
  };
}

export const AuditEventModel =
  mongoose.models.AuditEvent || mongoose.model('AuditEvent', auditEventSchema);
