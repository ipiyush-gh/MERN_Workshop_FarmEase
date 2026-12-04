import mongoose from 'mongoose';
import { ROLES } from '../constants/enums.js';

const staffAssignmentSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    tenantId: { type: String, required: true },
    centreId: { type: String, required: true },
    role: { type: String, enum: [ROLES.OFFICER, ROLES.ADMIN], required: true },
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
    assignedBy: { type: String, required: true },
  },
  { timestamps: true, versionKey: false, collection: 'staff_assignments' }
);

staffAssignmentSchema.index({ userId: 1, tenantId: 1, centreId: 1 }, { unique: true });
staffAssignmentSchema.index({ tenantId: 1, centreId: 1, status: 1 });

export const StaffAssignmentModel =
  mongoose.models.StaffAssignment || mongoose.model('StaffAssignment', staffAssignmentSchema);
