import mongoose from 'mongoose';
import { ROLES, USER_STATUS } from '../constants/enums.js';

const userSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    village: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true },
    verified: { type: Boolean, default: false },
    status: {
      type: String,
      enum: Object.values(USER_STATUS),
      default: USER_STATUS.UNVERIFIED,
    },
    assignedCentreId: { type: String },
    assignedCentreLabel: { type: String },
    tenantLabel: { type: String, required: true },
  },
  { timestamps: true, versionKey: false, collection: 'users' }
);

export function toPublicUser(userDoc) {
  if (!userDoc) return null;
  const u = typeof userDoc.toObject === 'function' ? userDoc.toObject() : userDoc;
  return {
    id: u.id,
    tenantId: u.tenantId,
    name: u.name,
    email: u.email,
    phone: u.phone,
    ...(u.village ? { village: u.village } : {}),
    role: u.role,
    verified: Boolean(u.verified),
    ...(u.assignedCentreId ? { assignedCentreId: u.assignedCentreId } : {}),
    ...(u.assignedCentreLabel ? { assignedCentreLabel: u.assignedCentreLabel } : {}),
    tenantLabel: u.tenantLabel,
  };
}

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
