import mongoose from 'mongoose';
import { ROLES } from '../constants/enums.js';

const sessionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    csrfToken: { type: String, required: true },
    userId: { type: String, required: true, index: true },
    tenantId: { type: String, required: true },
    role: { type: String, enum: Object.values(ROLES), required: true },
    lastActiveAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false, collection: 'sessions' }
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SessionModel = mongoose.models.Session || mongoose.model('Session', sessionSchema);
