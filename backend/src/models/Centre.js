import mongoose from 'mongoose';

const centreSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    tenantId: { type: String, required: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    nameMr: { type: String, required: true, trim: true },
    location: { type: String, required: true, trim: true },
    locationMr: { type: String, required: true, trim: true },
    crops: { type: String, required: true, trim: true },
    cropsMr: { type: String, required: true, trim: true },
    deskPhone: { type: String, required: true, trim: true },
    operatingHours: { type: String, required: true, trim: true },
    gateLabel: { type: String, required: true, trim: true },
    postponeCutoffMinutes: { type: Number, default: 0, min: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false, collection: 'centres' }
);

centreSchema.index({ tenantId: 1, id: 1 }, { unique: true });
centreSchema.index({ tenantId: 1, code: 1 }, { unique: true });
centreSchema.index({ tenantId: 1, active: 1 });

export function toPublicCentre(doc) {
  if (!doc) return null;
  const c = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: c.id,
    tenantId: c.tenantId,
    code: c.code,
    name: c.name,
    nameMr: c.nameMr,
    location: c.location,
    locationMr: c.locationMr,
    crops: c.crops,
    cropsMr: c.cropsMr,
    deskPhone: c.deskPhone,
    operatingHours: c.operatingHours,
    gateLabel: c.gateLabel,
    active: Boolean(c.active),
  };
}

export const CentreModel = mongoose.models.Centre || mongoose.model('Centre', centreSchema);
