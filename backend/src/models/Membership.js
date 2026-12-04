import mongoose from 'mongoose';
import { ROLES } from '../constants/enums.js';

const membershipSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    tenantId: { type: String, required: true },
    role: { type: String, enum: Object.values(ROLES), required: true },
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
    provisionedBy: { type: String, required: true },
  },
  { timestamps: true, versionKey: false, collection: 'memberships' }
);

membershipSchema.index({ userId: 1, tenantId: 1 }, { unique: true });

export const MembershipModel =
  mongoose.models.Membership || mongoose.model('Membership', membershipSchema);
